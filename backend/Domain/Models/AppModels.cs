namespace TtsApi.Domain.Models;

public record TtsRequest(string Text, string? Voice, string? Rate);
public record HistoryItem(Guid Id, string Text, string Voice, string Rate, DateTimeOffset CreatedAt, string AudioBase64);
public record HistorySummary(Guid Id, string Text, string Voice, string Rate, DateTimeOffset CreatedAt);
public record UserProfile(string UserId, string Email, string Name, string Picture, DateTimeOffset CreatedAt, DateTimeOffset LastSeenAt);
public record UsageEntry(Guid Id, string UserId, string Email, string Name, int CharacterCount, string Voice, string Rate, DateTimeOffset CreatedAt, decimal EstimatedCostUsd);
public record AdminOverviewSummary(int TotalUsers, int TotalRequests, int TotalCharacters, decimal TotalEstimatedCostUsd, DateTimeOffset? LastRequestAt);
public record AdminUserOverview(string UserId, string Email, string Name, int TotalRequests, int TotalCharacters, decimal TotalEstimatedCostUsd, DateTimeOffset CreatedAt, DateTimeOffset LastSeenAt, DateTimeOffset? LastUsedAt);
public record AdminUsageOverview(Guid Id, string UserId, string Email, string Name, int CharacterCount, string Voice, string Rate, decimal EstimatedCostUsd, DateTimeOffset CreatedAt);
public record AdminOverviewResponse(AdminOverviewSummary Summary, IReadOnlyCollection<AdminUserOverview> Users, IReadOnlyCollection<AdminUsageOverview> RecentUsage);
public record AuthenticatedUser(string UserId, string? Email, string? Name, string? Picture);
public record SubscriptionPlanDefinition(string Id, string Name, int DurationDays, decimal PriceUsd);
public record SubscriptionPlanOption(string Id, string Name, int DurationDays, decimal PriceUsd);
public record SubscriptionMarketOption(string Market, IReadOnlyCollection<string> PaymentMethods);
public record SubscriptionOptionsResponse(IReadOnlyCollection<SubscriptionPlanOption> Plans, SubscriptionMarketOption Vietnam, SubscriptionMarketOption International);
public record SubscriptionCheckoutRequest(string PlanId, string PaymentMethod, string Market);
public record UserSubscriptionSummary(string PlanId, string PlanName, string PaymentMethod, DateTimeOffset StartsAt, DateTimeOffset ExpiresAt);
public record SubscriptionStatusResponse(bool HasActiveSubscription, UserSubscriptionSummary? Subscription, int FreeRequestsLimit, int FreeRequestsRemaining, bool IsFreeTrialEligible);
public record SubscriptionCheckoutResponse(string Message, UserSubscriptionSummary? Subscription, string? RedirectUrl, string Status);
public record LemonSettings(
    string ApiBaseUrl,
    string ApiKey,
    string StoreId,
    string VariantDay1,
    string VariantDay7,
    string VariantMonth1,
    string WebhookSecret,
    string ReturnUrl)
{
    public bool IsCheckoutConfigured =>
        !string.IsNullOrWhiteSpace(ApiBaseUrl) &&
        !string.IsNullOrWhiteSpace(ApiKey) &&
        !string.IsNullOrWhiteSpace(StoreId) &&
        !string.IsNullOrWhiteSpace(VariantDay1) &&
        !string.IsNullOrWhiteSpace(VariantDay7) &&
        !string.IsNullOrWhiteSpace(VariantMonth1) &&
        !string.IsNullOrWhiteSpace(ReturnUrl);

    public bool IsWebhookConfigured =>
        IsCheckoutConfigured &&
        !string.IsNullOrWhiteSpace(WebhookSecret);
}
public record UserSubscription(Guid Id, string UserId, string PlanId, string PaymentMethod, string Market, string Status, DateTimeOffset StartsAt, DateTimeOffset ExpiresAt, DateTimeOffset CreatedAt);
public record PaymentTransaction(Guid Id, string UserId, string PlanId, string PaymentMethod, string Market, decimal Amount, string Currency, string Status, DateTimeOffset CreatedAt);
