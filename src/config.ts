function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

// Só para testes: multiplica o atraso do gateway simulado. O `compose.yaml` não a define.
function delayScale(): number {
  const value = Number(process.env.GATEWAY_DELAY_SCALE || 1);
  if (!(value >= 0 && value < Infinity)) throw new Error('GATEWAY_DELAY_SCALE inválida');
  return value;
}

export const config = {
  gatewayDelayScale: delayScale(),
  databaseUrl: required('DATABASE_URL'),
  partnerApiKey: required('PARTNER_API_KEY'),
  port: Number(process.env.PORT ?? 3000),
};
