import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export type OutboxEventStatus = "pending" | "dispatched" | "failed";

export interface IOutboxEvent {
  eventType: "document.ingestion";
  aggregateId: Types.ObjectId;
  payload: {
    documentId: string;
    ownerId: string;
  };
  status: OutboxEventStatus;
  attempts: number;
  nextAttemptAt: Date;
  dispatchedAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type OutboxEventDocument = IOutboxEvent & Document;

const outboxEventSchema = new Schema<IOutboxEvent>(
  {
    eventType: {
      type: String,
      enum: ["document.ingestion"],
      required: true,
    },
    aggregateId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    payload: {
      documentId: { type: String, required: true },
      ownerId: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ["pending", "dispatched", "failed"],
      default: "pending",
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    nextAttemptAt: {
      type: Date,
      default: Date.now,
    },
    dispatchedAt: {
      type: Date,
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

outboxEventSchema.index({ status: 1, nextAttemptAt: 1 });
outboxEventSchema.index({ aggregateId: 1, eventType: 1 });

export const OutboxEventModel: Model<IOutboxEvent> =
  mongoose.models.OutboxEvent ??
  mongoose.model<IOutboxEvent>("OutboxEvent", outboxEventSchema);
