// Types for the data user of Supabase
export interface SupabaseAuthUser {
	id: string
	email?: string
	user_metadata?: {
		full_name?: string
		name?: string
		avatar_url?: string
		picture?: string
	}
}
