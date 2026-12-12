export async function callHousehold(supabase, operation, args = {}) {
  const { data, error } = await supabase.rpc(operation, args)
  if (error) throw error
  return data
}

export const joinMessages = {
  invalid_code: 'That code was not recognized. Check it and try again.',
  rate_limited: 'Too many attempts. Please wait 15 minutes and try again.',
  already_member: 'You already belong to a household. Leave it before joining another.',
}
