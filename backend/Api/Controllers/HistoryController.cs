using Microsoft.AspNetCore.Mvc;
using TtsApi.Application.Services;

namespace TtsApi.Api.Controllers;

[ApiController]
[Route("api/history")]
public sealed class HistoryController(AppFacadeService appFacadeService) : ControllerBase
{
    [HttpGet]
    public Task<IResult> GetHistory()
    {
        return appFacadeService.GetHistoryAsync(HttpContext);
    }

    [HttpGet("{id:guid}/audio")]
    public Task<IResult> GetHistoryAudio(Guid id)
    {
        return appFacadeService.GetHistoryAudioAsync(id, HttpContext);
    }

    [HttpDelete("{id:guid}")]
    public Task<IResult> DeleteHistoryItem(Guid id)
    {
        return appFacadeService.DeleteHistoryItemAsync(id, HttpContext);
    }

    [HttpDelete]
    public Task<IResult> ClearHistory()
    {
        return appFacadeService.ClearHistoryAsync(HttpContext);
    }
}
