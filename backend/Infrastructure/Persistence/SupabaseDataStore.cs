using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using TtsApi.Domain.Models;

namespace TtsApi.Infrastructure.Persistence;

public sealed class SupabaseDataStore(string baseUrl, string serviceRoleKey, HttpClient client)
{
    private readonly string _baseUrl = baseUrl.TrimEnd('/');
    private readonly string _serviceRoleKey = serviceRoleKey;
    private readonly HttpClient _client = client;
    private readonly JsonSerializerOptions _jsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<bool> UpsertUserProfileAsync(UserProfile profile)
    {
        var payload = new[]
        {
            new SupabaseUserProfileRow(profile.UserId, profile.Email, profile.Name, profile.Picture, profile.CreatedAt, profile.LastSeenAt)
        };
        using var response = await SendAsync(HttpMethod.Post, "user_profiles?on_conflict=user_id", payload, "resolution=merge-duplicates,return=minimal");
        return response?.IsSuccessStatusCode == true;
    }

    public async Task<bool> AddHistoryAsync(string userId, HistoryItem historyItem)
    {
        var payload = new[]
        {
            new SupabaseHistoryRow(historyItem.Id, userId, historyItem.Text, historyItem.Voice, historyItem.Rate, historyItem.CreatedAt, historyItem.AudioBase64)
        };
        using var response = await SendAsync(HttpMethod.Post, "tts_history", payload, "return=minimal");
        return response?.IsSuccessStatusCode == true;
    }

    public async Task<bool> AddUsageAsync(UsageEntry usageEntry)
    {
        var payload = new[]
        {
            new SupabaseUsageRow(usageEntry.Id, usageEntry.UserId, usageEntry.Email, usageEntry.Name, usageEntry.CharacterCount, usageEntry.Voice, usageEntry.Rate, usageEntry.CreatedAt, usageEntry.EstimatedCostUsd)
        };
        using var response = await SendAsync(HttpMethod.Post, "tts_usage", payload, "return=minimal");
        return response?.IsSuccessStatusCode == true;
    }

    public async Task<IReadOnlyCollection<HistoryItem>?> GetHistoryAsync(string userId)
    {
        var filterUserId = Uri.EscapeDataString($"eq.{userId}");
        using var response = await SendAsync(HttpMethod.Get, $"tts_history?user_id={filterUserId}&select=id,text,voice,rate,created_at,audio_base64&order=created_at.desc&limit=50");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabaseHistoryRow>(response);
        return rows.Select(row => new HistoryItem(row.Id, row.Text, row.Voice, row.Rate, row.CreatedAt, row.AudioBase64)).ToArray();
    }

    public async Task<HistoryItem?> GetHistoryItemAsync(string userId, Guid id)
    {
        var filterUserId = Uri.EscapeDataString($"eq.{userId}");
        var filterId = Uri.EscapeDataString($"eq.{id}");
        using var response = await SendAsync(HttpMethod.Get, $"tts_history?user_id={filterUserId}&id={filterId}&select=id,text,voice,rate,created_at,audio_base64&limit=1");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabaseHistoryRow>(response);
        var row = rows.FirstOrDefault();
        return row is null ? null : new HistoryItem(row.Id, row.Text, row.Voice, row.Rate, row.CreatedAt, row.AudioBase64);
    }

    public async Task<bool?> DeleteHistoryItemAsync(string userId, Guid id)
    {
        var filterUserId = Uri.EscapeDataString($"eq.{userId}");
        var filterId = Uri.EscapeDataString($"eq.{id}");
        using var response = await SendAsync(HttpMethod.Delete, $"tts_history?user_id={filterUserId}&id={filterId}", null, "return=representation");
        if (response is null)
            return null;
        if (!response.IsSuccessStatusCode)
            return null;

        var rows = await ReadArrayAsync<SupabaseHistoryRow>(response);
        return rows.Length > 0;
    }

    public async Task<bool> ClearHistoryAsync(string userId)
    {
        var filterUserId = Uri.EscapeDataString($"eq.{userId}");
        using var response = await SendAsync(HttpMethod.Delete, $"tts_history?user_id={filterUserId}", null, "return=minimal");
        return response?.IsSuccessStatusCode == true;
    }

    public async Task<IReadOnlyCollection<UserProfile>?> GetUserProfilesAsync()
    {
        using var response = await SendAsync(HttpMethod.Get, "user_profiles?select=user_id,email,name,picture,created_at,last_seen_at&limit=5000");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabaseUserProfileRow>(response);
        return rows.Select(row => new UserProfile(row.UserId, row.Email, row.Name, row.Picture, row.CreatedAt, row.LastSeenAt)).ToArray();
    }

    public async Task<IReadOnlyCollection<UsageEntry>?> GetUsageEntriesAsync()
    {
        using var response = await SendAsync(HttpMethod.Get, "tts_usage?select=id,user_id,email,name,character_count,voice,rate,created_at,estimated_cost_usd&order=created_at.desc&limit=5000");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabaseUsageRow>(response);
        return rows.Select(row => new UsageEntry(row.Id, row.UserId, row.Email, row.Name, row.CharacterCount, row.Voice, row.Rate, row.CreatedAt, row.EstimatedCostUsd)).ToArray();
    }

    public async Task<int?> GetUserUsageCountCappedAsync(string userId, int cap)
    {
        var capped = Math.Max(0, cap);
        if (capped == 0)
            return 0;

        var filterUserId = Uri.EscapeDataString($"eq.{userId}");
        using var response = await SendAsync(HttpMethod.Get, $"tts_usage?user_id={filterUserId}&select=id&order=created_at.desc&limit={capped}");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabaseEntityIdRow>(response);
        return rows.Length;
    }

    public async Task<UserSubscription?> GetLatestUserSubscriptionAsync(string userId)
    {
        var filterUserId = Uri.EscapeDataString($"eq.{userId}");
        using var response = await SendAsync(HttpMethod.Get, $"user_subscriptions?user_id={filterUserId}&select=id,user_id,plan_id,payment_method,market,status,starts_at,expires_at,created_at&order=expires_at.desc&limit=1");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabaseUserSubscriptionRow>(response);
        var row = rows.FirstOrDefault();
        return row is null
            ? null
            : new UserSubscription(row.Id, row.UserId, row.PlanId, row.PaymentMethod, row.Market, row.Status, row.StartsAt, row.ExpiresAt, row.CreatedAt);
    }

    public async Task<UserSubscription?> GetActiveSubscriptionAsync(string userId, DateTimeOffset now)
    {
        var filterUserId = Uri.EscapeDataString($"eq.{userId}");
        var filterStatus = Uri.EscapeDataString("eq.active");
        var filterExpiry = Uri.EscapeDataString($"gte.{now:O}");
        using var response = await SendAsync(HttpMethod.Get, $"user_subscriptions?user_id={filterUserId}&status={filterStatus}&expires_at={filterExpiry}&select=id,user_id,plan_id,payment_method,market,status,starts_at,expires_at,created_at&order=expires_at.desc&limit=1");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabaseUserSubscriptionRow>(response);
        var row = rows.FirstOrDefault();
        return row is null
            ? null
            : new UserSubscription(row.Id, row.UserId, row.PlanId, row.PaymentMethod, row.Market, row.Status, row.StartsAt, row.ExpiresAt, row.CreatedAt);
    }

    public async Task<bool> UpsertUserSubscriptionAsync(UserSubscription subscription)
    {
        var payload = new[]
        {
            new SupabaseUserSubscriptionRow(
                subscription.Id,
                subscription.UserId,
                subscription.PlanId,
                subscription.PaymentMethod,
                subscription.Market,
                subscription.Status,
                subscription.StartsAt,
                subscription.ExpiresAt,
                subscription.CreatedAt)
        };
        using var response = await SendAsync(HttpMethod.Post, "user_subscriptions?on_conflict=user_id", payload, "resolution=merge-duplicates,return=minimal");
        return response?.IsSuccessStatusCode == true;
    }

    public async Task<bool> AddPaymentTransactionAsync(PaymentTransaction transaction)
    {
        var payload = new[]
        {
            new SupabasePaymentTransactionRow(
                transaction.Id,
                transaction.UserId,
                transaction.PlanId,
                transaction.PaymentMethod,
                transaction.Market,
                transaction.Amount,
                transaction.Currency,
                transaction.Status,
                transaction.CreatedAt)
        };
        using var response = await SendAsync(HttpMethod.Post, "payment_transactions", payload, "return=minimal");
        return response?.IsSuccessStatusCode == true;
    }

    /// <summary>The status of a stored payment, empty when there is none, or null when the read failed.</summary>
    public async Task<string?> GetPaymentStatusAsync(Guid id)
    {
        using var response = await SendAsync(HttpMethod.Get, $"payment_transactions?id=eq.{id}&select=status&limit=1");
        if (response?.IsSuccessStatusCode != true)
            return null;

        var rows = await ReadArrayAsync<SupabasePaymentStatusRow>(response);
        return rows.FirstOrDefault()?.Status ?? string.Empty;
    }

    public async Task<bool> CompletePaymentAsync(Guid id)
    {
        using var response = await SendAsync(HttpMethod.Patch, $"payment_transactions?id=eq.{id}", new SupabasePaymentStatusRow("completed"), "return=minimal");
        return response?.IsSuccessStatusCode == true;
    }

    private async Task<HttpResponseMessage?> SendAsync(HttpMethod method, string relativePathAndQuery, object? payload = null, string? prefer = null)
    {
        using var request = new HttpRequestMessage(method, $"{_baseUrl}/rest/v1/{relativePathAndQuery}");
        request.Headers.Add("apikey", _serviceRoleKey);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _serviceRoleKey);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        if (!string.IsNullOrWhiteSpace(prefer))
            request.Headers.Add("Prefer", prefer);

        if (payload is not null)
            request.Content = new StringContent(JsonSerializer.Serialize(payload, _jsonOptions), Encoding.UTF8, "application/json");

        try
        {
            return await _client.SendAsync(request);
        }
        catch
        {
            return null;
        }
    }

    private async Task<T[]> ReadArrayAsync<T>(HttpResponseMessage response)
    {
        await using var stream = await response.Content.ReadAsStreamAsync();
        return await JsonSerializer.DeserializeAsync<T[]>(stream, _jsonOptions) ?? [];
    }
}

internal record SupabaseHistoryRow(
    [property: JsonPropertyName("id")] Guid Id,
    [property: JsonPropertyName("user_id")] string UserId,
    [property: JsonPropertyName("text")] string Text,
    [property: JsonPropertyName("voice")] string Voice,
    [property: JsonPropertyName("rate")] string Rate,
    [property: JsonPropertyName("created_at")] DateTimeOffset CreatedAt,
    [property: JsonPropertyName("audio_base64")] string AudioBase64);

internal record SupabaseUserProfileRow(
    [property: JsonPropertyName("user_id")] string UserId,
    [property: JsonPropertyName("email")] string Email,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("picture")] string Picture,
    [property: JsonPropertyName("created_at")] DateTimeOffset CreatedAt,
    [property: JsonPropertyName("last_seen_at")] DateTimeOffset LastSeenAt);

internal record SupabaseUsageRow(
    [property: JsonPropertyName("id")] Guid Id,
    [property: JsonPropertyName("user_id")] string UserId,
    [property: JsonPropertyName("email")] string Email,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("character_count")] int CharacterCount,
    [property: JsonPropertyName("voice")] string Voice,
    [property: JsonPropertyName("rate")] string Rate,
    [property: JsonPropertyName("created_at")] DateTimeOffset CreatedAt,
    [property: JsonPropertyName("estimated_cost_usd")] decimal EstimatedCostUsd);

internal record SupabaseEntityIdRow(
    [property: JsonPropertyName("id")] Guid Id);

internal record SupabaseUserSubscriptionRow(
    [property: JsonPropertyName("id")] Guid Id,
    [property: JsonPropertyName("user_id")] string UserId,
    [property: JsonPropertyName("plan_id")] string PlanId,
    [property: JsonPropertyName("payment_method")] string PaymentMethod,
    [property: JsonPropertyName("market")] string Market,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("starts_at")] DateTimeOffset StartsAt,
    [property: JsonPropertyName("expires_at")] DateTimeOffset ExpiresAt,
    [property: JsonPropertyName("created_at")] DateTimeOffset CreatedAt);

internal record SupabasePaymentStatusRow(
    [property: JsonPropertyName("status")] string Status);

internal record SupabasePaymentTransactionRow(
    [property: JsonPropertyName("id")] Guid Id,
    [property: JsonPropertyName("user_id")] string UserId,
    [property: JsonPropertyName("plan_id")] string PlanId,
    [property: JsonPropertyName("payment_method")] string PaymentMethod,
    [property: JsonPropertyName("market")] string Market,
    [property: JsonPropertyName("amount")] decimal Amount,
    [property: JsonPropertyName("currency")] string Currency,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("created_at")] DateTimeOffset CreatedAt);
