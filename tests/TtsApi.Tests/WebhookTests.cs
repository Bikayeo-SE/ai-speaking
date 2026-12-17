using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;

namespace TtsApi.Tests;

public class WebhookTests
{
    private readonly FakeBackends _backends = new();

    [Fact]
    public async Task An_order_activates_the_plan_and_answers_200_so_that_it_is_not_sent_again()
    {
        Assert.Equal(200, await SendAsync("order_created", "100"));

        AssertDaysLeft(7);
        Assert.Equal("completed", Assert.Single(_backends.Transactions)["status"]!.ToString());
    }

    [Fact]
    public async Task A_repeated_order_event_does_not_extend_the_plan()
    {
        await SendAsync("order_created", "100");
        Assert.Equal(200, await SendAsync("order_created", "100"));

        AssertDaysLeft(7);
        Assert.Single(_backends.Transactions);
    }

    [Fact]
    public async Task The_events_that_accompany_a_new_subscription_count_once()
    {
        await SendAsync("order_created", "100");
        await SendAsync("subscription_created", "200");
        await SendAsync("subscription_payment_success", "300", "initial");

        AssertDaysLeft(7);
        Assert.Single(_backends.Transactions);
    }

    [Fact]
    public async Task A_renewal_extends_the_plan_once()
    {
        await SendAsync("order_created", "100");
        await SendAsync("subscription_payment_success", "301", "renewal");
        await SendAsync("subscription_payment_success", "301", "renewal");

        AssertDaysLeft(14);
        Assert.Equal(2, _backends.Transactions.Count);
    }

    [Fact]
    public async Task A_second_order_extends_the_plan()
    {
        await SendAsync("order_created", "100");
        await SendAsync("order_created", "101");

        AssertDaysLeft(14);
    }

    [Fact]
    public async Task A_storage_failure_asks_for_a_retry_and_the_retry_activates_the_plan()
    {
        _backends.FailSubscriptionWrites = true;
        Assert.Equal(503, await SendAsync("order_created", "100"));
        Assert.Empty(_backends.Subscriptions);

        _backends.FailSubscriptionWrites = false;
        Assert.Equal(200, await SendAsync("order_created", "100"));

        AssertDaysLeft(7);
        Assert.Equal("completed", Assert.Single(_backends.Transactions)["status"]!.ToString());
    }

    [Fact]
    public async Task A_wrong_signature_is_rejected()
    {
        Assert.Equal(401, await SendAsync("order_created", "100", secret: "wrong"));

        Assert.Empty(_backends.Subscriptions);
    }

    private async Task<int?> SendAsync(string eventName, string id, string? billingReason = null, string secret = FakeBackends.WebhookSecret)
    {
        var body = JsonSerializer.Serialize(new
        {
            meta = new { event_name = eventName, custom_data = new { user_id = "user-1", plan_id = "day_7" } },
            data = new { id, attributes = new { billing_reason = billingReason } }
        });
        var signature = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(body))).ToLowerInvariant();
        var result = await _backends.CreateService().HandleLemonSqueezyWebhookAsync(signature, body);
        return Assert.IsAssignableFrom<IStatusCodeHttpResult>(result).StatusCode;
    }

    private void AssertDaysLeft(int days)
    {
        var expiresAt = DateTimeOffset.Parse(Assert.Single(_backends.Subscriptions)["expires_at"]!.ToString());
        Assert.Equal(days, (expiresAt - DateTimeOffset.UtcNow).TotalDays, 0.01);
    }
}
