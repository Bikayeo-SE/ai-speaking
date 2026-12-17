targetScope = 'subscription'

param location string = 'southeastasia'
param staticWebAppLocation string = 'eastasia'
param resourceGroupName string = 'rg-tts-app'
param appName string = 'tts-api-app'
param staticWebAppName string = 'tts-web-app'
param speechAccountName string = 'tts-speech'
param skuName string = 'B1'
param supabaseProjectId string = 'your-project-ref'
@secure()
param supabaseServiceRoleKey string
@secure()
param supabaseAnonKey string
@secure()
param supabaseJwtSecret string
param supabaseStorageBucket string = 'tts-audio'

resource rg 'Microsoft.Resources/resourceGroups@2022-09-01' = {
  name: resourceGroupName
  location: location
}

module appStack './modules/app-stack.bicep' = {
  name: 'app-stack-deploy'
  scope: rg
  params: {
    location: location
    staticWebAppLocation: staticWebAppLocation
    appName: appName
    staticWebAppName: staticWebAppName
    speechAccountName: speechAccountName
    skuName: skuName
    supabaseProjectId: supabaseProjectId
    supabaseServiceRoleKey: supabaseServiceRoleKey
    supabaseAnonKey: supabaseAnonKey
    supabaseJwtSecret: supabaseJwtSecret
    supabaseStorageBucket: supabaseStorageBucket
  }
}

output backendAppName string = appStack.outputs.backendAppName
output staticWebName string = appStack.outputs.staticWebName
output speechEndpoint string = appStack.outputs.speechEndpoint
output supabaseUrl string = 'https://${supabaseProjectId}.supabase.co'
