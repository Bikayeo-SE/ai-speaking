using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using TtsApi.Domain.Models;

namespace TtsApi.Tests;

public class SpeechAndAdminTests
{
    private readonly FakeBackends _backends = new();

    [Theory]
    [InlineData("en-US-JennyNeural", "medium", "en-US")]
    [InlineData("vi-VN-HoaiMyNeural", "x-fast", "vi-VN")]
    [InlineData(null, null, "en-US")]
    public async Task A_valid_request_reaches_the_speech_service(string? voice, string? rate, string language)
    {
        var result = await GenerateAsync("Tom & Jerry <b>", voice, rate);

        Assert.IsType<FileContentHttpResult>(result);
        var ssml = Assert.Single(_backends.SpeechRequests);
        Assert.Contains($"xml:lang=\"{language}\"", ssml);
        Assert.Contains("Tom &amp; Jerry &lt;b&gt;", ssml);
    }

    [Theory]
    [InlineData("en", "medium")]
    [InlineData("en-US-JennyNeural\"><break time=\"10s\"/>", "medium")]
    [InlineData("en-US-JennyNeural\n", "medium")]
    [InlineData("en-US-JennyNeural", "900%")]
    [InlineData("en-US-JennyNeural", "fast\"><break/>")]
    public async Task An_unknown_voice_or_speed_is_rejected_before_the_speech_service(string voice, string rate)
    {
        var result = await GenerateAsync("Hello", voice, rate);

        Assert.Equal(400, Assert.IsAssignableFrom<IStatusCodeHttpResult>(result).StatusCode);
        Assert.Empty(_backends.SpeechRequests);
    }

    [Fact]
    public async Task Nobody_is_admin_when_no_admin_is_configured()
    {
        Assert.IsType<ForbidHttpResult>(await _backends.CreateService().GetAdminOverviewAsync(FakeBackends.SignedInRequest()));
    }

    [Fact]
    public async Task Only_a_configured_email_is_admin()
    {
        var service = _backends.CreateService(FakeBackends.AdminEmail);
        Assert.IsType<ForbidHttpResult>(await service.GetAdminOverviewAsync(FakeBackends.SignedInRequest()));

        _backends.SignedInEmail = FakeBackends.AdminEmail;
        Assert.IsType<Ok<AdminOverviewResponse>>(await service.GetAdminOverviewAsync(FakeBackends.SignedInRequest()));
    }

    private Task<IResult> GenerateAsync(string text, string? voice, string? rate)
        => _backends.CreateService().GenerateTtsAsync(FakeBackends.SignedInRequest(), new TtsRequest(text, voice, rate));
}
