using Microsoft.AspNetCore.Mvc;
using TtsApi.Application.Services;

namespace TtsApi.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(AppFacadeService appFacadeService) : ControllerBase
{
    [HttpGet("google-client-id")]
    public IResult GetGoogleClientId()
    {
        return appFacadeService.GetGoogleClientId();
    }
}
