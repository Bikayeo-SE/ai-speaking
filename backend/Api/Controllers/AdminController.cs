using Microsoft.AspNetCore.Mvc;
using TtsApi.Application.Services;

namespace TtsApi.Api.Controllers;

[ApiController]
[Route("api/admin")]
public sealed class AdminController(AppFacadeService appFacadeService) : ControllerBase
{
    [HttpGet("access")]
    public Task<IResult> GetAccess()
    {
        return appFacadeService.GetAdminAccessAsync(HttpContext);
    }

    [HttpGet("overview")]
    public Task<IResult> GetOverview()
    {
        return appFacadeService.GetAdminOverviewAsync(HttpContext);
    }
}
