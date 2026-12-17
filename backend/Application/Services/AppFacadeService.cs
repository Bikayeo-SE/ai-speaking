using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.HttpResults;
using TtsApi.Domain.Models;
using TtsApi.Infrastructure.Persistence;

namespace TtsApi.Application.Services;

public sealed partial class AppFacadeService(IConfiguration configuration, IHttpClientFactory httpFactory)
{
    private const int FreeTrialRequestLimit = 5;
    private static readonly HashSet<string> AllowedRates = ["x-slow", "slow", "medium", "fast", "x-fast"];
    private readonly IHttpClientFactory _httpFactory = httpFactory;
    private readonly string _googleAuthClientId = ResolveOptionalSetting(configuration, "GOOGLE_AUTH_CLIENT_ID", "GoogleAuth:ClientId") ?? string.Empty;
    private readonly string _azureSpeechKey = ResolveRequiredSetting(configuration, "AZURE_SPEECH_KEY", "AzureSpeech:Key");
    private readonly string _azureSpeechRegion = ResolveRequiredSetting(configuration, "AZURE_SPEECH_REGION", "AzureSpeech:Region");
    private readonly string _supabaseUrl = NormalizeSupabaseUrl(ResolveRequiredSetting(configuration, "SUPABASE_URL", "Supabase:Url"));
    private readonly string _supabaseServiceRoleKey = ResolveRequiredSetting(configuration, "SUPABASE_SERVICE_ROLE_KEY", "Supabase:ServiceRoleKey");
    private readonly HashSet<string> _adminEmails = ResolveAdminEmails(configuration);
    private readonly IReadOnlyDictionary<string, SubscriptionPlanDefinition> _subscriptionPlans = BuildSubscriptionPlans();
    private readonly LemonSettings _lemonSettings = ResolveLemonSettings(configuration);

    public IResult GetGoogleClientId()
    {
        return Results.Ok(new { clientId = _googleAuthClientId });
    }

    public IResult GetSubscriptionOptions()
    {
        return Results.Ok(new SubscriptionOptionsResponse(
            _subscriptionPlans.Values.Select(plan => new SubscriptionPlanOption(plan.Id, plan.Name, plan.DurationDays, plan.PriceUsd)).ToArray(),
            new SubscriptionMarketOption("vn", ["lemon_squeezy"]),
            new SubscriptionMarketOption("international", ["lemon_squeezy"])));
    }

    public async Task<IResult> GetSubscriptionStatusAsync(HttpContext httpContext)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        var now = DateTimeOffset.UtcNow;
        if (IsAdminUser(user, _adminEmails))
        {
            return Results.Ok(new SubscriptionStatusResponse(
                true,
                new UserSubscriptionSummary("admin_access", "Admin Access", "lemon_squeezy", now, now.AddYears(10)),
                FreeTrialRequestLimit,
                0,
                false));
        }

        var supabaseStore = CreateSupabaseStore();
        var subscription = await supabaseStore.GetActiveSubscriptionAsync(user.UserId, now);
        if (subscription is null)
        {
            var latestSubscription = await supabaseStore.GetLatestUserSubscriptionAsync(user.UserId);
            var isFreeTrialEligible = latestSubscription is null;
            var freeRequestsRemaining = 0;
            if (isFreeTrialEligible)
            {
                var usedRequests = await supabaseStore.GetUserUsageCountCappedAsync(user.UserId, FreeTrialRequestLimit);
                if (usedRequests is null)
                    return Results.Problem("Failed to read free trial usage from Supabase.", statusCode: StatusCodes.Status503ServiceUnavailable);
                freeRequestsRemaining = Math.Max(0, FreeTrialRequestLimit - usedRequests.Value);
            }

            return Results.Ok(new SubscriptionStatusResponse(false, null, FreeTrialRequestLimit, freeRequestsRemaining, isFreeTrialEligible));
        }

        var planName = _subscriptionPlans.TryGetValue(subscription.PlanId, out var plan)
            ? plan.Name
            : subscription.PlanId;

        return Results.Ok(new SubscriptionStatusResponse(
            true,
            new UserSubscriptionSummary(subscription.PlanId, planName, subscription.PaymentMethod, subscription.StartsAt, subscription.ExpiresAt),
            FreeTrialRequestLimit,
            0,
            false));
    }

    public async Task<IResult> GetAdminAccessAsync(HttpContext httpContext)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        return Results.Ok(new { isAdmin = IsAdminUser(user, _adminEmails) });
    }

    public async Task<IResult> CheckoutSubscriptionAsync(HttpContext httpContext, SubscriptionCheckoutRequest request)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        var normalizedPlanId = (request.PlanId ?? string.Empty).Trim().ToLowerInvariant();
        if (!_subscriptionPlans.TryGetValue(normalizedPlanId, out var plan))
            return Results.BadRequest(new { message = "Invalid subscription plan." });

        var paymentMethod = NormalizePaymentMethod(request.PaymentMethod);
        if (!IsPaymentMethodAllowed(paymentMethod))
            return Results.BadRequest(new { message = "Selected payment method is not available for this market." });

        return await CreateLemonSqueezyCheckoutAsync(user, plan);
    }

    public async Task<IResult> HandleLemonSqueezyWebhookAsync(string signature, string rawBody)
    {
        // Lemon Squeezy sends an event again unless the answer is exactly 200.
        if (!_lemonSettings.IsWebhookConfigured)
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);

        if (!VerifyLemonSqueezySignature(signature, rawBody, _lemonSettings.WebhookSecret))
            return Results.StatusCode(StatusCodes.Status401Unauthorized);

        using var json = JsonDocument.Parse(rawBody);
        var root = json.RootElement;
        var eventName = TryGetString(root, "meta", "event_name");
        var objectId = TryGetString(root, "data", "id");
        if (string.IsNullOrWhiteSpace(objectId))
            return Results.Ok();

        // One purchase sends several events. The order stands for the first payment and a renewal invoice for each
        // later one, so subscription_created and the initial invoice are ignored.
        string paymentKey;
        if (eventName == "order_created")
            paymentKey = $"order:{objectId}";
        else if (eventName == "subscription_payment_success" && TryGetString(root, "data", "attributes", "billing_reason") == "renewal")
            paymentKey = $"invoice:{objectId}";
        else
            return Results.Ok();

        var userId = TryGetString(root, "meta", "custom_data", "user_id");
        userId = string.IsNullOrWhiteSpace(userId) ? TryGetString(root, "meta", "custom_data", "userId") : userId;
        userId = string.IsNullOrWhiteSpace(userId) ? TryGetString(root, "data", "attributes", "custom_data", "user_id") : userId;
        userId = string.IsNullOrWhiteSpace(userId) ? TryGetString(root, "data", "attributes", "custom_data", "userId") : userId;
        if (string.IsNullOrWhiteSpace(userId))
            return Results.Ok();

        var planId = TryGetString(root, "meta", "custom_data", "plan_id");
        planId = string.IsNullOrWhiteSpace(planId) ? TryGetString(root, "meta", "custom_data", "planId") : planId;
        planId = string.IsNullOrWhiteSpace(planId) ? TryGetString(root, "data", "attributes", "custom_data", "plan_id") : planId;
        planId = string.IsNullOrWhiteSpace(planId) ? TryGetString(root, "data", "attributes", "custom_data", "planId") : planId;

        if (string.IsNullOrWhiteSpace(planId))
        {
            var variantId = TryGetString(root, "data", "attributes", "first_order_item", "variant_id");
            planId = ResolvePlanIdFromVariantId(variantId);
        }

        if (string.IsNullOrWhiteSpace(planId) || !_subscriptionPlans.TryGetValue(planId, out var plan))
            return Results.Ok();

        return await ActivateSubscriptionAsync(paymentKey, userId, plan, "lemon_squeezy", "global")
            ? Results.Ok()
            : Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }

    public async Task<IResult> GenerateTtsAsync(HttpContext httpContext, TtsRequest request)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        if (string.IsNullOrWhiteSpace(request.Text) || request.Text.Length > 5000)
            return Results.BadRequest(new { message = "Text is required and must be <= 5000 characters." });

        // Both values go into the SSML as they are, so only known forms are accepted.
        var voice = string.IsNullOrWhiteSpace(request.Voice) ? "en-US-JennyNeural" : request.Voice;
        var rate = string.IsNullOrWhiteSpace(request.Rate) ? "medium" : request.Rate;
        var voiceMatch = VoiceName().Match(voice);
        if (!voiceMatch.Success || !AllowedRates.Contains(rate))
            return Results.BadRequest(new { message = "Unknown voice or speed." });
        var lang = voiceMatch.Groups["lang"].Value;

        var now = DateTimeOffset.UtcNow;
        var supabaseStore = CreateSupabaseStore();
        if (!IsAdminUser(user, _adminEmails))
        {
            var activeSubscription = await supabaseStore.GetActiveSubscriptionAsync(user.UserId, now);
            if (activeSubscription is null)
            {
                var latestSubscription = await supabaseStore.GetLatestUserSubscriptionAsync(user.UserId);
                if (latestSubscription is not null)
                    return Results.Json(new { message = "An active subscription is required. Please choose 1 day, 7 days, or 1 month plan." }, statusCode: StatusCodes.Status402PaymentRequired);

                var usedRequests = await supabaseStore.GetUserUsageCountCappedAsync(user.UserId, FreeTrialRequestLimit);
                if (usedRequests is null)
                    return Results.Problem("Failed to read free trial usage from Supabase.", statusCode: StatusCodes.Status503ServiceUnavailable);

                var freeRequestsRemaining = Math.Max(0, FreeTrialRequestLimit - usedRequests.Value);
                if (freeRequestsRemaining <= 0)
                    return Results.Json(new { message = "Your 5 free requests have been used. Please subscribe to continue." }, statusCode: StatusCodes.Status402PaymentRequired);
            }
        }

        var escapedText = System.Security.SecurityElement.Escape(request.Text);
        var ssml = $"""
            <speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{lang}">
                <voice name="{voice}">
                    <prosody rate="{rate}">{escapedText}</prosody>
                </voice>
            </speak>
            """;

        var speechClient = _httpFactory.CreateClient("AzureSpeech");
        var endpoint = $"https://{_azureSpeechRegion}.tts.speech.microsoft.com/cognitiveservices/v1";

        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, endpoint);
        httpRequest.Headers.Add("Ocp-Apim-Subscription-Key", _azureSpeechKey);
        httpRequest.Headers.Add("X-Microsoft-OutputFormat", "audio-24khz-96kbitrate-mono-mp3");
        httpRequest.Headers.Add("User-Agent", "TtsApp/1.0");
        httpRequest.Content = new StringContent(ssml, Encoding.UTF8, "application/ssml+xml");

        using var response = await speechClient.SendAsync(httpRequest);
        if (!response.IsSuccessStatusCode)
        {
            var error = await response.Content.ReadAsStringAsync();
            return Results.Problem($"Azure Speech returned {(int)response.StatusCode}: {error}");
        }

        var audioBytes = await response.Content.ReadAsByteArrayAsync();
        var characterCount = request.Text.Length;
        var estimatedCostUsd = EstimateCostUsd(characterCount);
        var profileEmail = user.Email ?? string.Empty;
        var profileName = user.Name ?? "Google User";
        var profilePicture = user.Picture ?? string.Empty;
        var historyId = Guid.NewGuid();
        var usageId = Guid.NewGuid();

        var upsertedProfile = await supabaseStore.UpsertUserProfileAsync(new UserProfile(user.UserId, profileEmail, profileName, profilePicture, now, now));
        var addedHistory = await supabaseStore.AddHistoryAsync(user.UserId, new HistoryItem(historyId, request.Text, voice, rate, now, Convert.ToBase64String(audioBytes)));
        var addedUsage = await supabaseStore.AddUsageAsync(new UsageEntry(usageId, user.UserId, profileEmail, profileName, characterCount, voice, rate, now, estimatedCostUsd));
        if (!upsertedProfile || !addedHistory || !addedUsage)
            return Results.Problem("Failed to persist data to Supabase.", statusCode: StatusCodes.Status503ServiceUnavailable);

        return Results.File(audioBytes, "audio/mpeg", "speech.mp3");
    }

    public async Task<IResult> GetHistoryAsync(HttpContext httpContext)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        var supabaseHistory = await CreateSupabaseStore().GetHistoryAsync(user.UserId);
        if (supabaseHistory is null)
            return Results.Problem("Failed to read history from Supabase.", statusCode: StatusCodes.Status503ServiceUnavailable);

        return Results.Ok(supabaseHistory.Select(item => new HistorySummary(item.Id, item.Text, item.Voice, item.Rate, item.CreatedAt)).ToArray());
    }

    public async Task<IResult> GetHistoryAudioAsync(Guid id, HttpContext httpContext)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        var supabaseItem = await CreateSupabaseStore().GetHistoryItemAsync(user.UserId, id);
        if (supabaseItem is null)
            return Results.NotFound(new { message = "History item not found." });

        try
        {
            var bytes = Convert.FromBase64String(supabaseItem.AudioBase64);
            return Results.File(bytes, "audio/mpeg", "speech.mp3");
        }
        catch
        {
            return Results.Problem("History audio data is invalid.", statusCode: StatusCodes.Status500InternalServerError);
        }
    }

    public async Task<IResult> DeleteHistoryItemAsync(Guid id, HttpContext httpContext)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        var deletedFromSupabase = await CreateSupabaseStore().DeleteHistoryItemAsync(user.UserId, id);
        if (deletedFromSupabase is null)
            return Results.Problem("Failed to delete history item in Supabase.", statusCode: StatusCodes.Status503ServiceUnavailable);

        return deletedFromSupabase.Value
            ? Results.NoContent()
            : Results.NotFound(new { message = "History item not found." });
    }

    public async Task<IResult> ClearHistoryAsync(HttpContext httpContext)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        var cleared = await CreateSupabaseStore().ClearHistoryAsync(user.UserId);
        if (!cleared)
            return Results.Problem("Failed to clear history in Supabase.", statusCode: StatusCodes.Status503ServiceUnavailable);

        return Results.NoContent();
    }

    public async Task<IResult> GetAdminOverviewAsync(HttpContext httpContext)
    {
        var user = await ResolveGoogleUserAsync(httpContext, _googleAuthClientId);
        if (user is null)
            return Results.Unauthorized();

        if (!IsAdminUser(user, _adminEmails))
            return Results.Forbid();

        var supabaseStore = CreateSupabaseStore();
        var supabaseProfiles = await supabaseStore.GetUserProfilesAsync();
        var supabaseUsage = await supabaseStore.GetUsageEntriesAsync();
        if (supabaseProfiles is null || supabaseUsage is null)
            return Results.Problem("Failed to read admin overview from Supabase.", statusCode: StatusCodes.Status503ServiceUnavailable);

        return Results.Ok(BuildAdminOverviewResponse(supabaseProfiles, supabaseUsage));
    }

    private SupabaseDataStore CreateSupabaseStore()
        => new(_supabaseUrl, _supabaseServiceRoleKey, _httpFactory.CreateClient("Supabase"));

    private async Task<IResult> CreateLemonSqueezyCheckoutAsync(AuthenticatedUser user, SubscriptionPlanDefinition plan)
    {
        if (!_lemonSettings.IsCheckoutConfigured)
            return Results.Problem("Lemon Squeezy is not configured on the server.", statusCode: StatusCodes.Status503ServiceUnavailable);

        var variantId = ResolveVariantId(plan.Id);
        if (string.IsNullOrWhiteSpace(variantId))
            return Results.Problem("No Lemon Squeezy variant configured for this plan.", statusCode: StatusCodes.Status503ServiceUnavailable);

        var payload = new
        {
            data = new
            {
                type = "checkouts",
                attributes = new
                {
                    checkout_data = new
                    {
                        custom = new
                        {
                            user_id = user.UserId,
                            plan_id = plan.Id
                        }
                    },
                    checkout_options = new
                    {
                        embed = false
                    },
                    product_options = new
                    {
                        redirect_url = _lemonSettings.ReturnUrl
                    }
                },
                relationships = new
                {
                    store = new
                    {
                        data = new { type = "stores", id = _lemonSettings.StoreId }
                    },
                    variant = new
                    {
                        data = new { type = "variants", id = variantId }
                    }
                }
            }
        };

        var client = _httpFactory.CreateClient("LemonSqueezy");
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_lemonSettings.ApiBaseUrl.TrimEnd('/')}/v1/checkouts");
        request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", _lemonSettings.ApiKey);
        request.Headers.Accept.Add(new System.Net.Http.Headers.MediaTypeWithQualityHeaderValue("application/vnd.api+json"));
        request.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/vnd.api+json");

        using var response = await client.SendAsync(request);
        if (!response.IsSuccessStatusCode)
        {
            var error = await response.Content.ReadAsStringAsync();
            return Results.Problem($"Lemon Squeezy checkout creation failed: {(int)response.StatusCode} {error}", statusCode: StatusCodes.Status502BadGateway);
        }

        await using var stream = await response.Content.ReadAsStreamAsync();
        using var json = await JsonDocument.ParseAsync(stream);
        var checkoutUrl = TryGetString(json.RootElement, "data", "attributes", "url");
        if (string.IsNullOrWhiteSpace(checkoutUrl))
            return Results.Problem("Lemon Squeezy checkout URL was missing.", statusCode: StatusCodes.Status502BadGateway);

        return Results.Ok(new SubscriptionCheckoutResponse("Redirecting to Lemon Squeezy payment page.", null, checkoutUrl, "pending"));
    }

    /// <summary>
    /// Adds the plan once per payment, however often the event arrives. The payment id is derived from the payment, so
    /// a repeated event finds the first one, and an attempt that stopped half-way ("pending") is finished by the retry.
    /// </summary>
    private async Task<bool> ActivateSubscriptionAsync(string paymentKey, string userId, SubscriptionPlanDefinition plan, string paymentMethod, string market)
    {
        var now = DateTimeOffset.UtcNow;
        var paymentId = new Guid(SHA256.HashData(Encoding.UTF8.GetBytes($"lemon_squeezy:{paymentKey}")).AsSpan(0, 16));
        var supabaseStore = CreateSupabaseStore();

        var status = await supabaseStore.GetPaymentStatusAsync(paymentId);
        if (status is null)
            return false;
        if (status == "completed")
            return true;
        if (status.Length == 0)
        {
            var transaction = new PaymentTransaction(paymentId, userId, plan.Id, paymentMethod, market, plan.PriceUsd, "usd", "pending", now);
            if (!await supabaseStore.AddPaymentTransactionAsync(transaction))
                return false;
        }

        var latestSubscription = await supabaseStore.GetLatestUserSubscriptionAsync(userId);
        if (latestSubscription?.Id == paymentId)
            return await supabaseStore.CompletePaymentAsync(paymentId);

        var startsAt = latestSubscription is not null && latestSubscription.ExpiresAt > now
            ? latestSubscription.ExpiresAt
            : now;
        var expiresAt = startsAt.AddDays(plan.DurationDays);

        var subscription = new UserSubscription(paymentId, userId, plan.Id, paymentMethod, market, "active", startsAt, expiresAt, now);

        return await supabaseStore.UpsertUserSubscriptionAsync(subscription)
            && await supabaseStore.CompletePaymentAsync(paymentId);
    }

    private string ResolveVariantId(string planId)
    {
        return planId switch
        {
            "day_1" => _lemonSettings.VariantDay1,
            "day_7" => _lemonSettings.VariantDay7,
            "month_1" => _lemonSettings.VariantMonth1,
            _ => string.Empty
        };
    }

    private string ResolvePlanIdFromVariantId(string variantId)
    {
        if (string.Equals(variantId, _lemonSettings.VariantDay1, StringComparison.Ordinal))
            return "day_1";
        if (string.Equals(variantId, _lemonSettings.VariantDay7, StringComparison.Ordinal))
            return "day_7";
        if (string.Equals(variantId, _lemonSettings.VariantMonth1, StringComparison.Ordinal))
            return "month_1";
        return string.Empty;
    }

    private static string TryGetString(JsonElement element, params string[] path)
    {
        var current = element;
        foreach (var part in path)
        {
            if (current.ValueKind != JsonValueKind.Object || !current.TryGetProperty(part, out current))
                return string.Empty;
        }

        return current.ValueKind switch
        {
            JsonValueKind.String => current.GetString() ?? string.Empty,
            JsonValueKind.Number => current.GetRawText(),
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            _ => string.Empty
        };
    }

    private static bool VerifyLemonSqueezySignature(string signature, string rawBody, string secret)
    {
        if (string.IsNullOrWhiteSpace(signature) || string.IsNullOrWhiteSpace(rawBody) || string.IsNullOrWhiteSpace(secret))
            return false;

        var expected = ComputeHmacSha256(rawBody, secret);
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(signature.Trim().ToLowerInvariant()));
    }

    private async Task<AuthenticatedUser?> ResolveGoogleUserAsync(HttpContext context, string expectedAudience)
    {
        if (!context.Request.Headers.TryGetValue("Authorization", out var authHeader))
            return null;

        var headerValue = authHeader.ToString();
        if (!headerValue.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return null;

        var idToken = headerValue["Bearer ".Length..].Trim();
        if (string.IsNullOrWhiteSpace(idToken))
            return null;

        var client = _httpFactory.CreateClient("GoogleAuth");
        using var response = await client.GetAsync($"https://oauth2.googleapis.com/tokeninfo?id_token={Uri.EscapeDataString(idToken)}");
        if (!response.IsSuccessStatusCode)
            return null;

        await using var stream = await response.Content.ReadAsStreamAsync();
        using var json = await JsonDocument.ParseAsync(stream);
        var root = json.RootElement;

        var aud = root.TryGetProperty("aud", out var audElement) ? audElement.GetString() : null;
        if (!string.IsNullOrWhiteSpace(expectedAudience) && !string.Equals(expectedAudience, aud, StringComparison.Ordinal))
            return null;

        var userId = root.TryGetProperty("sub", out var subElement) ? subElement.GetString() : null;
        if (string.IsNullOrWhiteSpace(userId))
            return null;

        var email = root.TryGetProperty("email", out var emailElement) ? emailElement.GetString() : null;
        var name = root.TryGetProperty("name", out var nameElement) ? nameElement.GetString() : null;
        var picture = root.TryGetProperty("picture", out var pictureElement) ? pictureElement.GetString() : null;
        return new AuthenticatedUser(userId, email, name, picture);
    }

    private static bool IsAdminUser(AuthenticatedUser user, IReadOnlySet<string> adminEmails)
    {
        if (string.IsNullOrWhiteSpace(user.Email))
            return false;
        return adminEmails.Contains(user.Email.Trim().ToLowerInvariant());
    }

    private static string ResolveRequiredSetting(IConfiguration config, string environmentKey, string configKey)
    {
        var value = ResolveOptionalSetting(config, environmentKey, configKey);
        if (!string.IsNullOrWhiteSpace(value))
            return value;
        throw new InvalidOperationException($"Missing required setting: {environmentKey} (or {configKey}).");
    }

    private static string? ResolveOptionalSetting(IConfiguration config, string environmentKey, string configKey)
    {
        var fromEnvironment = Environment.GetEnvironmentVariable(environmentKey);
        if (!string.IsNullOrWhiteSpace(fromEnvironment))
            return fromEnvironment.Trim();

        var fromConfiguration = config[configKey];
        return string.IsNullOrWhiteSpace(fromConfiguration) ? null : fromConfiguration.Trim();
    }

    private static string NormalizeSupabaseUrl(string value)
    {
        var trimmed = value.Trim();
        if (trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
            trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed.TrimEnd('/');
        }

        var reference = trimmed
            .Replace("https://", string.Empty, StringComparison.OrdinalIgnoreCase)
            .Replace("http://", string.Empty, StringComparison.OrdinalIgnoreCase)
            .Split('/')[0];

        return $"https://{reference}.supabase.co";
    }

    private static HashSet<string> ResolveAdminEmails(IConfiguration config)
    {
        var fromEnvironment = Environment.GetEnvironmentVariable("ADMIN_EMAILS");
        if (!string.IsNullOrWhiteSpace(fromEnvironment))
        {
            return fromEnvironment
                .Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Where(email => !string.IsNullOrWhiteSpace(email))
                .Select(email => email.ToLowerInvariant())
                .ToHashSet();
        }

        return config.GetSection("Admin:Emails")
            .Get<string[]>()?
            .Where(email => !string.IsNullOrWhiteSpace(email))
            .Select(email => email.Trim().ToLowerInvariant())
            .ToHashSet() ?? [];
    }

    private static decimal EstimateCostUsd(int characterCount)
    {
        const decimal costPerMillionCharacters = 16m;
        var estimatedCost = (characterCount / 1_000_000m) * costPerMillionCharacters;
        return decimal.Round(estimatedCost, 6, MidpointRounding.AwayFromZero);
    }

    private static IReadOnlyDictionary<string, SubscriptionPlanDefinition> BuildSubscriptionPlans()
    {
        return new Dictionary<string, SubscriptionPlanDefinition>(StringComparer.OrdinalIgnoreCase)
        {
            ["day_1"] = new SubscriptionPlanDefinition("day_1", "1 Day", 1, 1m),
            ["day_7"] = new SubscriptionPlanDefinition("day_7", "7 Days", 7, 5m),
            ["month_1"] = new SubscriptionPlanDefinition("month_1", "1 Month", 30, 17m)
        };
    }

    private static string NormalizePaymentMethod(string? method)
    {
        var value = (method ?? string.Empty).Trim().ToLowerInvariant();
        if (value is "lemonsqueezy" or "lemon-squeezy" or "lemon_squeezy")
            return "lemon_squeezy";
        return value;
    }

    private static bool IsPaymentMethodAllowed(string paymentMethod)
    {
        return paymentMethod == "lemon_squeezy";
    }

    private static LemonSettings ResolveLemonSettings(IConfiguration config)
    {
        var apiBaseUrl = ResolveOptionalSetting(config, "LEMON_SQUEEZY_API_BASE_URL", "LemonSqueezy:ApiBaseUrl") ?? "https://api.lemonsqueezy.com";
        var apiKey = ResolveOptionalSetting(config, "LEMON_SQUEEZY_API_KEY", "LemonSqueezy:ApiKey") ?? string.Empty;
        var storeId = ResolveOptionalSetting(config, "LEMON_SQUEEZY_STORE_ID", "LemonSqueezy:StoreId") ?? string.Empty;
        var variantDay1 = ResolveOptionalSetting(config, "LEMON_SQUEEZY_VARIANT_DAY_1", "LemonSqueezy:VariantDay1") ?? string.Empty;
        var variantDay7 = ResolveOptionalSetting(config, "LEMON_SQUEEZY_VARIANT_DAY_7", "LemonSqueezy:VariantDay7") ?? string.Empty;
        var variantMonth1 = ResolveOptionalSetting(config, "LEMON_SQUEEZY_VARIANT_MONTH_1", "LemonSqueezy:VariantMonth1") ?? string.Empty;
        var webhookSecret = ResolveOptionalSetting(config, "LEMON_SQUEEZY_WEBHOOK_SECRET", "LemonSqueezy:WebhookSecret") ?? string.Empty;
        var returnUrl = ResolveOptionalSetting(config, "LEMON_SQUEEZY_RETURN_URL", "LemonSqueezy:ReturnUrl") ?? string.Empty;
        return new LemonSettings(apiBaseUrl.Trim(), apiKey.Trim(), storeId.Trim(), variantDay1.Trim(), variantDay7.Trim(), variantMonth1.Trim(), webhookSecret.Trim(), returnUrl.Trim());
    }

    [GeneratedRegex(@"\A(?<lang>[a-z]{2,3}-[A-Z]{2})-[A-Za-z]+Neural\z")]
    private static partial Regex VoiceName();

    private static string ComputeHmacSha256(string data, string key)
    {
        var keyBytes = Encoding.UTF8.GetBytes(key);
        var dataBytes = Encoding.UTF8.GetBytes(data);
        using var hmac = new HMACSHA256(keyBytes);
        var hash = hmac.ComputeHash(dataBytes);
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    private static AdminOverviewResponse BuildAdminOverviewResponse(IReadOnlyCollection<UserProfile> profiles, IReadOnlyCollection<UsageEntry> usage)
    {
        var usageEntries = usage.OrderByDescending(item => item.CreatedAt).ToArray();
        var profileByUserId = profiles.ToDictionary(item => item.UserId, item => item);

        foreach (var usageItem in usageEntries)
        {
            if (profileByUserId.ContainsKey(usageItem.UserId))
                continue;

            profileByUserId[usageItem.UserId] = new UserProfile(usageItem.UserId, usageItem.Email, usageItem.Name, string.Empty, usageItem.CreatedAt, usageItem.CreatedAt);
        }

        var usageByUser = usageEntries.GroupBy(item => item.UserId).ToDictionary(group => group.Key, group => group.ToArray());

        var userOverviews = profileByUserId.Values
            .Select(profile =>
            {
                var hasUsage = usageByUser.TryGetValue(profile.UserId, out var userUsage);
                var userItems = hasUsage ? userUsage! : [];
                var totalRequests = userItems.Length;
                var totalCharacters = userItems.Sum(item => item.CharacterCount);
                var totalEstimatedCostUsd = userItems.Sum(item => item.EstimatedCostUsd);
                var lastUsedAt = userItems.FirstOrDefault()?.CreatedAt;
                return new AdminUserOverview(
                    profile.UserId,
                    profile.Email,
                    profile.Name,
                    totalRequests,
                    totalCharacters,
                    decimal.Round(totalEstimatedCostUsd, 6, MidpointRounding.AwayFromZero),
                    profile.CreatedAt,
                    profile.LastSeenAt,
                    lastUsedAt);
            })
            .OrderByDescending(item => item.LastUsedAt ?? item.LastSeenAt)
            .ToArray();

        var summary = new AdminOverviewSummary(
            userOverviews.Length,
            usageEntries.Length,
            usageEntries.Sum(item => item.CharacterCount),
            decimal.Round(usageEntries.Sum(item => item.EstimatedCostUsd), 6, MidpointRounding.AwayFromZero),
            usageEntries.FirstOrDefault()?.CreatedAt);

        var recentUsage = usageEntries
            .Take(200)
            .Select(item => new AdminUsageOverview(item.Id, item.UserId, item.Email, item.Name, item.CharacterCount, item.Voice, item.Rate, item.EstimatedCostUsd, item.CreatedAt))
            .ToArray();

        return new AdminOverviewResponse(summary, userOverviews, recentUsage);
    }
}
