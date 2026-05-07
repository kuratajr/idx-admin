export type TunnelProtocol = "tcp" | "udp" | "http" | "https"

export type TunnelConfig = {
    id: string
    server_addr: string
    protocol: TunnelProtocol
    local_host: string
    local_port: number
    requested_port?: number
    enabled: boolean
    insecure_skip_verify?: boolean
}

export type TunnelDesiredState = {
    replace?: boolean
    tunnels: TunnelConfig[]
}

