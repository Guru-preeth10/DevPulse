import 'dotenv/config';
import express, { Request, Response } from 'express';
import healthRoutes from './routes/health.routes';
import { errorHandler } from './middleware/error.middleware';
import devRoutes from './routes/dev.routes';
import projectRoutes from './routes/project.routes';
import authRoutes from './routes/auth.routes';
import { connectDB } from './config/db';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON bodies
app.use(express.json());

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

// Connect to MongoDB before starting the server
const startServer = async (): Promise<void> => {
  try {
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
