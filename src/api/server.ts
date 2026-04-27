import {
    ModelBatchMoveServerForm,
    ModelServer,
    ModelServerConfigForm,
    ModelServerForm,
    ModelServerTaskResponse,
} from "@/types"

import { FetcherMethod, fetcher } from "./api"

export type GenerateGcpAccessTokenBody = {
    workstation?: string
    ttl?: string
    oauth2_gg_id?: number
}

export type GenerateGcpAccessTokenResult = {
    workstation: string
    access_token: string
    expire_time?: string
}

export const updateServer = async (id: number, data: ModelServerForm): Promise<void> => {
    return fetcher<void>(FetcherMethod.PATCH, `/api/v1/server/${id}`, data)
}

export const generateServerGcpAccessToken = async (
    id: number,
    body?: GenerateGcpAccessTokenBody,
): Promise<GenerateGcpAccessTokenResult> => {
    return fetcher<GenerateGcpAccessTokenResult>(
        FetcherMethod.POST,
        `/api/v1/server/${id}/gcp/access-token`,
        body ?? null,
    )
}

export const deleteServer = async (id: number[]): Promise<void> => {
    return fetcher<void>(FetcherMethod.POST, "/api/v1/batch-delete/server", id)
}

export const batchMoveServer = async (data: ModelBatchMoveServerForm): Promise<void> => {
    return fetcher<void>(FetcherMethod.POST, "/api/v1/batch-move/server", data)
}

export const forceUpdateServer = async (id: number[]): Promise<ModelServerTaskResponse> => {
    return fetcher<ModelServerTaskResponse>(FetcherMethod.POST, "/api/v1/force-update/server", id)
}

export const getServers = async (): Promise<ModelServer[]> => {
    return fetcher<ModelServer[]>(FetcherMethod.GET, "/api/v1/server", null)
}

export const getServerConfig = async (id: number): Promise<string> => {
    return fetcher<string>(FetcherMethod.GET, `/api/v1/server/config/${id}`, null)
}

export const setServerConfig = async (
    data: ModelServerConfigForm,
): Promise<ModelServerTaskResponse> => {
    return fetcher<ModelServerTaskResponse>(FetcherMethod.POST, `/api/v1/server/config`, data)
}
