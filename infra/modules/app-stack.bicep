targetScope = 'resourceGroup'

param location string
param staticWebAppLocation string
param appName string
param staticWebAppName string
param speechAccountName string
param skuName string
param supabaseProjectId string
@secure()
param supabaseServiceRoleKey string
@secure()
param supabaseAnonKey string
@secure()
param supabaseJwtSecret string
param supabaseStorageBucket string

resource appServicePlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: '${appName}-plan'
  location: location
  sku: {
    name: skuName
    tier: 'Basic'
    capacity: 1
  }
  properties: {
    reserved: true
  }
}

resource speechAccount 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: speechAccountName
  location: location
  kind: 'SpeechServices'
  sku: {
    name: 'S0'
  }
  properties: {}
}

resource webApp 'Microsoft.Web/sites@2023-12-01' = {
  name: appName
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|8.0'
      appSettings: [
        {
          name: 'AZURE_SPEECH_KEY'
          value: speechAccount.listKeys().key1
        }
        {
          name: 'AZURE_SPEECH_REGION'
          value: location
        }
        {
          name: 'SUPABASE_URL'
          value: 'https://${supabaseProjectId}.supabase.co'
        }
        {
          name: 'SUPABASE_SERVICE_ROLE_KEY'
          value: supabaseServiceRoleKey
        }
        {
          name: 'SUPABASE_ANON_KEY'
          value: supabaseAnonKey
        }
        {
          name: 'SUPABASE_JWT_SECRET'
          value: supabaseJwtSecret
        }
        {
          name: 'SUPABASE_STORAGE_BUCKET'
          value: supabaseStorageBucket
        }
      ]
    }
  }
}

resource staticWebApp 'Microsoft.Web/staticSites@2023-12-01' = {
  name: staticWebAppName
  location: staticWebAppLocation
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    allowConfigFileUpdates: true
  }
}

output backendAppName string = webApp.name
output staticWebName string = staticWebApp.name
output speechEndpoint string = speechAccount.properties.endpoint
