using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using TtsApi.Application.Services;

namespace TtsApi.Tests;

/// <summary>Stands in for Supabase, Google and Azure Speech, so that the tests run the real service code without a network.</summary>
internal sealed class FakeBackends : HttpMessageHandler, IHttpClientFactory
{
    public const string WebhookSecret = "test-secret";
    public const string AdminEmail = "admin@example.com";

    public string SignedInEmail { get; set; } = "user@example.com";
    public bool FailSubscriptionWrites { get; set; }
    public List<JsonObject> Subscriptions { get; } = [];
    public List<JsonObject> Transactions { get; } = [];
    public List<string> SpeechRequests { get; } = [];

    public AppFacadeService CreateService(params string[] adminEmails)
    {
        var settings = new Dictionary<string, string?>
        {
            ["AzureSpeech:Key"] = "key",
            ["AzureSpeech:Region"] = "region",
            ["GoogleAuth:ClientId"] = "client",
            ["Supabase:Url"] = "https://db.test",
            ["Supabase:ServiceRoleKey"] = "role",
            ["LemonSqueezy:ApiKey"] = "key",
            ["LemonSqueezy:StoreId"] = "1",
            ["LemonSqueezy:VariantDay1"] = "11",
            ["LemonSqueezy:VariantDay7"] = "17",
            ["LemonSqueezy:VariantMonth1"] = "30",
            ["LemonSqueezy:WebhookSecret"] = WebhookSecret,
            ["LemonSqueezy:ReturnUrl"] = "https://app.test"
        };
        for (var i = 0; i < adminEmails.Length; i++)
            settings[$"Admin:Emails:{i}"] = adminEmails[i];
        return new AppFacadeService(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), this);
    }

    public static HttpContext SignedInRequest()
    {
        var context = new DefaultHttpContext();
        context.Request.Headers.Authorization = "Bearer token";
        return context;
    }

    public HttpClient CreateClient(string name) => new(this, disposeHandler: false);

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var body = request.Content is null ? string.Empty : await request.Content.ReadAsStringAsync(cancellationToken);
        var uri = request.RequestUri!;

        if (uri.Host == "oauth2.googleapis.com")
            return Json($$"""{"aud":"client","sub":"user-1","email":"{{SignedInEmail}}"}""");
        if (uri.Host.EndsWith("tts.speech.microsoft.com", StringComparison.Ordinal))
        {
            SpeechRequests.Add(body);
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent([1, 2, 3]) };
        }

        return uri.AbsolutePath.Split('/')[^1] switch
        {
            "user_subscriptions" => HandleSubscriptions(request.Method, body),
            "payment_transactions" => HandleTransactions(request.Method, uri, body),
            _ => Json("[]")
        };
    }

    private HttpResponseMessage HandleSubscriptions(HttpMethod method, string body)
    {
        if (method == HttpMethod.Get)
            return Json(new JsonArray(Subscriptions.Select(row => row.DeepClone()).ToArray()).ToJsonString());
        if (FailSubscriptionWrites)
            return new HttpResponseMessage(HttpStatusCode.InternalServerError);

        Subscriptions.Clear(); // one row per user, and the tests use one user
        Subscriptions.Add(FirstRow(body));
        return new HttpResponseMessage(HttpStatusCode.Created);
    }

    private HttpResponseMessage HandleTransactions(HttpMethod method, Uri uri, string body)
    {
        var query = Uri.UnescapeDataString(uri.Query);
        var matching = Transactions.Where(row => query.Contains($"id=eq.{row["id"]}", StringComparison.Ordinal)).ToArray();
        if (method == HttpMethod.Get)
            return Json(new JsonArray(matching.Select(row => row.DeepClone()).ToArray()).ToJsonString());
        if (method == HttpMethod.Patch)
        {
            foreach (var row in matching)
                row["status"] = JsonNode.Parse(body)!["status"]!.GetValue<string>();
            return new HttpResponseMessage(HttpStatusCode.NoContent);
        }

        var added = FirstRow(body);
        if (Transactions.Any(row => row["id"]!.ToString() == added["id"]!.ToString()))
            return new HttpResponseMessage(HttpStatusCode.Conflict);
        Transactions.Add(added);
        return new HttpResponseMessage(HttpStatusCode.Created);
    }

    private static JsonObject FirstRow(string body) => (JsonObject)JsonNode.Parse(body)!.AsArray()[0]!.DeepClone();

    private static HttpResponseMessage Json(string json) => new(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
}
