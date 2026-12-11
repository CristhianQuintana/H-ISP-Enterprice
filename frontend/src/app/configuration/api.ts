import { ApiClient } from '../../services/api/api-client.ts'
import { readApiBaseUrl } from './env.ts'

export const apiClient = new ApiClient(readApiBaseUrl(import.meta.env.VITE_API_BASE_URL))
