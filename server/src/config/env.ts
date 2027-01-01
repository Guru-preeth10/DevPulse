const REQUIRED_ENV_VARS = ['MONGODB_URI', 'JWT_SECRET'] as const;

export const validateEnv = (): void => {
  const missingVars = REQUIRED_ENV_VARS.filter(
    (varName) => !process.env[varName]?.trim()
  );

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missingVars.join(', ')}`
    );
  }
};
