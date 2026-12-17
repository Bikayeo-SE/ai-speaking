using Microsoft.AspNetCore.Mvc;
using TtsApi.Application.Services;
using TtsApi.Domain.Models;

namespace TtsApi.Api.Controllers;

[ApiController]
[Route("api/subscription")]
public sealed class SubscriptionController(AppFacadeService appFacadeService) : ControllerBase
{
    [HttpGet("options")]
    public IResult GetOptions()
    {
        return appFacadeService.GetSubscriptionOptions();
    }

    [HttpGet("status")]
    public Task<IResult> GetStatus()
    {
        return appFacadeService.GetSubscriptionStatusAsync(HttpContext);
    }

    [HttpPost("checkout")]
    public Task<IResult> Checkout([FromBody] SubscriptionCheckoutRequest request)
    {
        return appFacadeService.CheckoutSubscriptionAsync(HttpContext, request);
    }

    [HttpPost("lemon-squeezy/webhook")]
    public async Task<IResult> HandleLemonSqueezyWebhook()
    {
        using var reader = new StreamReader(Request.Body);
        var rawBody = await reader.ReadToEndAsync();
        var signature = Request.Headers["X-Signature"].ToString();
        return await appFacadeService.HandleLemonSqueezyWebhookAsync(signature, rawBody);
    }
}
