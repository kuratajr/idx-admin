import { FetcherMethod, fetcher } from "@/api/api"

export type RawConfigMeta = {
    updated_at: number
    length: number
}

export const getRawConfigText = async (): Promise<string> => {
    const resp = await fetch("/api/v1/raw-config", { method: "GET" })
    if (!resp.ok) throw new Error(resp.statusText)
    return resp.text()
}

export const getRawConfigMeta = async (): Promise<RawConfigMeta> => {
    return fetcher<RawConfigMeta>(FetcherMethod.GET, "/api/v1/raw-config/meta", null)
}

export const putRawConfig = async (content: string): Promise<RawConfigMeta> => {
    return fetcher<RawConfigMeta>(FetcherMethod.PUT, "/api/v1/raw-config", { content })
}

