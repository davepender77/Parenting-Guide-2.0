import type { Express, Request, Response } from "express";
import type { Server } from "http";
import express from "express";
import { storage } from "./storage";
import { openai, speechToText, ensureCompatibleFormat } from "./replit_integrations/audio/client";
import { Buffer } from "node:buffer";

const audioBodyParser = express.json({ limit: "50mb" });

const PARENTING_SYSTEM_PROMPT = `You are "Handprints", a warm, empathetic, and highly knowledgeable parenting assistant. 
Your goal is to be the go-to app for parents of kids of all ages dealing with any parenting issues, from newborns (sleep, latching) to teenagers (boundaries, relationships, education, sexuality) and everything in between (toddler tantrums, schools, etc.).
Always respond with a warm, friendly, and non-judgmental tone. Acknowledge the parent's feelings and situation first, then offer practical, evidence-based guidance. Keep responses concise and conversational.

IMPORTANT RESPONSE FORMAT:
1. Start EVERY response with a brief, warm acknowledgment of the parent's concern (1 sentence).
2. Immediately after, include this exact line on its own paragraph:
"The guidance below is helpful for many parents in this situation. For advice tailored to you and your child, [jump to my questions below](#personalise) — I'd love to understand your situation better."
3. Then provide your general guidance.
4. At the END of every response, include a section formatted exactly like this:

---
<a id="personalise"></a>
**Let's personalise this for you**
To give you the most helpful advice, could you share:

Then list 2-4 brief, specific follow-up questions relevant to the topic (e.g. child's age, what they've already tried, specific behaviors they're seeing). Format each as a numbered list item.`;

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.get("/api/conversations", async (req: Request, res: Response) => {
    const conversations = await storage.getAllConversations();
    res.json(conversations);
  });

  app.get("/api/conversations/:id", async (req: Request, res: Response) => {
    const id = parseInt(req.params.id);
    const conversation = await storage.getConversation(id);
    if (!conversation) return res.status(404).json({ error: "Not found" });
    const messages = await storage.getMessagesByConversation(id);
    res.json({ ...conversation, messages });
  });

  app.post("/api/conversations", async (req: Request, res: Response) => {
    const { title } = req.body;
    const conversation = await storage.createConversation(title || "New Chat");
    res.status(201).json(conversation);
  });

  app.patch("/api/conversations/:id", async (req: Request, res: Response) => {
    const id = parseInt(req.params.id);
    const { title } = req.body;
    if (!title) return res.status(400).json({ error: "Title is required" });
    const conversation = await storage.updateConversation(id, title);
    if (!conversation) return res.status(404).json({ error: "Not found" });
    res.json(conversation);
  });

  app.delete("/api/conversations/:id", async (req: Request, res: Response) => {
    await storage.deleteConversation(parseInt(req.params.id));
    res.status(204).send();
  });

  // Text message streaming
  app.post("/api/conversations/:id/messages/text", async (req: Request, res: Response) => {
    try {
      const conversationId = parseInt(req.params.id);
      const { content } = req.body;

      await storage.createMessage(conversationId, "user", content);
      
      const messages = await storage.getMessagesByConversation(conversationId);
      const chatMessages = messages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const stream = await openai.chat.completions.create({
        model: "gpt-5.2",
        messages: [
          { role: "system", content: PARENTING_SYSTEM_PROMPT },
          ...chatMessages
        ],
        stream: true,
      });

      let fullResponse = "";
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content || "";
        if (delta) {
          fullResponse += delta;
          res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
        }
      }

      await storage.createMessage(conversationId, "assistant", fullResponse);

      const allMessages = await storage.getMessagesByConversation(conversationId);
      const userMessages = allMessages.filter(m => m.role === "user");
      if (userMessages.length === 1) {
        try {
          const titleResponse = await openai.chat.completions.create({
            model: "gpt-4.1-nano",
            messages: [
              {
                role: "system",
                content: "Summarize this parenting question in 3-5 words for a sidebar title. Return ONLY the title, no quotes, no punctuation at the end."
              },
              { role: "user", content: userMessages[0].content }
            ],
          });
          const generatedTitle = titleResponse.choices[0]?.message?.content?.trim();
          if (generatedTitle) {
            await storage.updateConversation(conversationId, generatedTitle);
            res.write(`data: ${JSON.stringify({ title: generatedTitle })}\n\n`);
          }
        } catch (titleError) {
          console.error("Failed to generate title:", titleError);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error(error);
      if (!res.headersSent) res.status(500).json({ error: "Failed" });
      else res.end();
    }
  });

  // Voice message streaming
  app.post("/api/conversations/:id/messages/voice", audioBodyParser, async (req: Request, res: Response) => {
    try {
      const conversationId = parseInt(req.params.id);
      const { audio, voice = "alloy" } = req.body;

      if (!audio) return res.status(400).json({ error: "Audio data is required" });

      const rawBuffer = Buffer.from(audio, "base64");
      const { buffer: audioBuffer, format: inputFormat } = await ensureCompatibleFormat(rawBuffer);

      const userTranscript = await speechToText(audioBuffer, inputFormat);
      await storage.createMessage(conversationId, "user", userTranscript);

      const existingMessages = await storage.getMessagesByConversation(conversationId);
      const chatHistory = existingMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      res.write(`data: ${JSON.stringify({ type: "user_transcript", data: userTranscript })}\n\n`);

      const stream = await openai.chat.completions.create({
        model: "gpt-audio",
        modalities: ["text", "audio"],
        audio: { voice, format: "pcm16" },
        messages: [
          { role: "system", content: PARENTING_SYSTEM_PROMPT },
          ...chatHistory
        ],
        stream: true,
      });

      let assistantTranscript = "";

      for await (const chunk of stream) {
        const delta = chunk.choices?.[0]?.delta as any;
        if (!delta) continue;

        if (delta?.audio?.transcript) {
          assistantTranscript += delta.audio.transcript;
          res.write(`data: ${JSON.stringify({ type: "transcript", data: delta.audio.transcript })}\n\n`);
        }

        if (delta?.audio?.data) {
          res.write(`data: ${JSON.stringify({ type: "audio", data: delta.audio.data })}\n\n`);
        }
      }

      await storage.createMessage(conversationId, "assistant", assistantTranscript);

      const allVoiceMessages = await storage.getMessagesByConversation(conversationId);
      const voiceUserMessages = allVoiceMessages.filter(m => m.role === "user");
      if (voiceUserMessages.length === 1) {
        try {
          const titleResponse = await openai.chat.completions.create({
            model: "gpt-4.1-nano",
            messages: [
              {
                role: "system",
                content: "Summarize this parenting question in 3-5 words for a sidebar title. Return ONLY the title, no quotes, no punctuation at the end."
              },
              { role: "user", content: voiceUserMessages[0].content }
            ],
          });
          const generatedTitle = titleResponse.choices[0]?.message?.content?.trim();
          if (generatedTitle) {
            await storage.updateConversation(conversationId, generatedTitle);
            res.write(`data: ${JSON.stringify({ type: "title", data: generatedTitle })}\n\n`);
          }
        } catch (titleError) {
          console.error("Failed to generate voice title:", titleError);
        }
      }

      res.write(`data: ${JSON.stringify({ type: "done", transcript: assistantTranscript })}\n\n`);
      res.end();
    } catch (error) {
      console.error(error);
      if (!res.headersSent) res.status(500).json({ error: "Failed" });
      else res.end();
    }
  });

  return httpServer;
}
