import 'dotenv/config';
import express, { Request, Response } from 'express';
import helmet from 'helmet';
import healthRoutes from './routes/health.routes';
import { errorHandler } from './middleware/error.middleware';
import devRoutes from './routes/dev.routes';
import projectRoutes from './routes/project.routes';
import authRoutes from './routes/auth.routes';
import { connectDB } from './config/db';
import { validateEnv } from './config/env';

const app = express();
const PORT = process.env.PORT || 3000;

// Set standard secure HTTP response headers
app.use(helmet());

// Middleware to parse JSON bodies with size limit
app.use(express.json({ limit: '10kb' }));

// API Routes
app.use('/api/health', healthRoutes);

console.log('Registering dev routes...');
app.use('/api/dev', devRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/auth', authRoutes);
// Root route
app.get('/', (req: Request, res: Response) => {
  res.send('Welcome to the DevPulse API!');
});

// Centralized Error Handling Middleware (must be registered last)
app.use(errorHandler);

// Validate environment variables and connect to MongoDB before starting the server
const startServer = async (): Promise<void> => {
  try {
    validateEnv();
    await connectDB();

    app.listen(PORT, () => {
      console.log(`Server is running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
