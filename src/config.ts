function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

export const config = {
  databaseUrl: required('DATABASE_URL'),
  partnerApiKey: required('PARTNER_API_KEY'),
  port: Number(process.env.PORT ?? 3000),
};
