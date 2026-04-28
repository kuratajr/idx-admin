import { FetcherMethod, fetcher } from "@/api/api"

/** Matches `internal/xtpro/server.TunnelView` JSON */
export type XtproTunnelView = {
    client_id: string
    key: string
    target: string
    protocol: string
    public_host: string
    public_port: number
    remote_ip: string
    last_seen: string
    bytes_up: number
    bytes_down: number
    active_connections: number
}

/** Matches `internal/xtpro/server.DashboardSnapshot` JSON */
export type XtproDashboardSnapshot = {
    active_tunnels: number
    active_users: number
    total_connections: number
    total_bytes_up: number
    total_bytes_down: number
    uptime_seconds: number
    uptime: string
    tunnels: XtproTunnelView[]
    database_users?: number
}

export type XtproOverview = {
    enabled: boolean
    snapshot: XtproDashboardSnapshot
}

export type XtproUserView = {
    id: string
    username: string
    email: string
    role: string
    api_key?: string
    created_at: string
    updated_at: string
}

export const getXtproOverview = async (): Promise<XtproOverview> => {
    return fetcher<XtproOverview>(FetcherMethod.GET, "/api/v1/xtpro/overview", null)
}

export const listXtproTunnels = async (): Promise<XtproTunnelView[]> => {
    return fetcher<XtproTunnelView[]>(FetcherMethod.GET, "/api/v1/xtpro/tunnels", null)
}

export const listXtproUsers = async (): Promise<XtproUserView[]> => {
    return fetcher<XtproUserView[]>(FetcherMethod.GET, "/api/v1/xtpro/users", null)
}

export const deleteXtproTunnel = async (id: string): Promise<{ deleted: boolean }> => {
    return fetcher<{ deleted: boolean }>(FetcherMethod.DELETE, `/api/v1/xtpro/tunnels/${encodeURIComponent(id)}`, null)
}
