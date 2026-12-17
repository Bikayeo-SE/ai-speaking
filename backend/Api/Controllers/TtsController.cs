using Microsoft.AspNetCore.Mvc;
using TtsApi.Application.Services;
using TtsApi.Domain.Models;

namespace TtsApi.Api.Controllers;

[ApiController]
[Route("api/tts")]
public sealed class TtsController(AppFacadeService appFacadeService) : ControllerBase
{
    [HttpPost]
    public Task<IResult> Generate([FromBody] TtsRequest request)
    {
        return appFacadeService.GenerateTtsAsync(HttpContext, request);
    }
}
