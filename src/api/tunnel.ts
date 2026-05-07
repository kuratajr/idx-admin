import { FetcherMethod, fetcher } from "@/api/api"
import type { TunnelDesiredState } from "@/types"

export const getServerTunnelStatus = async (id: number): Promise<string> => {
    return fetcher<string>(FetcherMethod.GET, `/api/v1/server/${id}/tunnel/status`, null)
}

export const syncServerTunnel = async (id: number, desired: TunnelDesiredState): Promise<string> => {
    return fetcher<string>(FetcherMethod.POST, `/api/v1/server/${id}/tunnel/sync`, desired)
}

