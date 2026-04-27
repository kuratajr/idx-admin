import { FetcherMethod, fetcher } from "@/api/api"

export type Oauth2Credential = {
    id: number
    provider: string
    external_account_id: string
    email?: string
    display_name?: string
    scopes?: string
    token_type?: string
    expires_at?: string
    last_refreshed_at?: string

    revoked: boolean
    revoked_at?: string
    revoked_by_user_id?: number
    revoke_reason?: string

    created_by_user_id: number
    created_at: string
    updated_at: string
}

export type Oauth2GrantGranteeType = "user" | "role" | "all"
export type Oauth2GrantPerm = "use" | "manage"

export type Oauth2CredentialGrant = {
    id: number
    credential_id: number
    grantee_type: Oauth2GrantGranteeType
    grantee_id: number
    perm: Oauth2GrantPerm
    created_by_user_id: number
    created_at: string
}

export const listOauth2Credentials = async (q?: { provider?: string; revoked?: boolean }): Promise<Oauth2Credential[]> => {
    return fetcher<Oauth2Credential[]>(FetcherMethod.GET, "/api/v1/oauth2/credentials", q ?? null)
}

export const listMyOauth2Credentials = async (): Promise<Oauth2Credential[]> => {
    return fetcher<Oauth2Credential[]>(FetcherMethod.GET, "/api/v1/oauth2/my-credentials", null)
}

export const revokeOauth2Credential = async (id: number, reason?: string): Promise<void> => {
    return fetcher<void>(FetcherMethod.POST, `/api/v1/oauth2/credentials/${id}/revoke`, { reason: reason ?? "" })
}

export const listOauth2CredentialGrants = async (credId: number): Promise<Oauth2CredentialGrant[]> => {
    return fetcher<Oauth2CredentialGrant[]>(FetcherMethod.GET, `/api/v1/oauth2/credentials/${credId}/grants`, null)
}

export const upsertOauth2CredentialGrant = async (
    credId: number,
    body: { grantee_type: Oauth2GrantGranteeType; grantee_id: number; perm: Oauth2GrantPerm },
): Promise<void> => {
    return fetcher<void>(FetcherMethod.POST, `/api/v1/oauth2/credentials/${credId}/grants`, body)
}

export const deleteOauth2CredentialGrant = async (credId: number, grantId: number): Promise<void> => {
    return fetcher<void>(FetcherMethod.POST, `/api/v1/oauth2/credentials/${credId}/grants/delete`, { grant_id: grantId })
}

