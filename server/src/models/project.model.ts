import { Schema, model } from 'mongoose';

export type ProjectStatus = 'active' | 'completed' | 'archived';

export interface IProject {
  name: string;
  description?: string;
  status: ProjectStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

const projectSchema = new Schema<IProject>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'archived'],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Project = model<IProject>('Project', projectSchema);
