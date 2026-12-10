import { Router, type Router as ExpressRouter } from "express";
import { authenticate } from "../../middlewares/authMiddleware.js";
import {
  askQuestion,
  createChat,
  deleteChat,
  getMessages,
  listChats,
  submitMessageFeedback,
  updateChat,
} from "./chatController.js";

const chatRouter: ExpressRouter = Router();

chatRouter.use(authenticate);

chatRouter.get("/", listChats);
chatRouter.post("/", createChat);
chatRouter.patch("/:id", updateChat);
chatRouter.delete("/:id", deleteChat);
chatRouter.get("/:id/messages", getMessages);
chatRouter.post("/:id/ask", askQuestion);
chatRouter.patch("/:id/messages/:messageId/feedback", submitMessageFeedback);

export default chatRouter;
