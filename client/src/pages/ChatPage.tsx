import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, Send, Mic, Square, Loader2 } from "lucide-react";
import { HandprintIcon, HandprintHero } from "../components/HandprintIcon";
import { Sidebar } from "../components/Sidebar";
import { ChatMessage } from "../components/ChatMessage";
import { ThemeToggle } from "../components/ThemeToggle";
import { Button, cn } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { useConversation, useTextStream, useCreateConversation } from "../hooks/use-chat";
import { useVoiceRecorder } from "../../replit_integrations/audio/useVoiceRecorder";
import { useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";

export default function ChatPage() {
  const [currentConvId, setCurrentConvId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [inputText, setInputText] = useState("");
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  
  const { data: conversation, isLoading } = useConversation(currentConvId);
  const { streamMessage, isStreaming, streamedText } = useTextStream();
  const createMutation = useCreateConversation();
  const recorder = useVoiceRecorder();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [conversation?.messages, streamedText, voiceTranscript]);

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim() || isStreaming) return;

    let targetId = currentConvId;
    
    if (!targetId) {
      const newConv = await createMutation.mutateAsync("New Chat");
      targetId = newConv.id;
      setCurrentConvId(targetId);
    }

    const content = inputText;
    setInputText("");
    
    await streamMessage(targetId, content);
  };

  const handleQuestionClick = useCallback(async (question: string) => {
    if (isStreaming) return;

    let targetId = currentConvId;

    if (!targetId) {
      const newConv = await createMutation.mutateAsync("New Chat");
      targetId = newConv.id;
      setCurrentConvId(targetId);
    }

    await streamMessage(targetId, question);
  }, [currentConvId, isStreaming, createMutation, streamMessage]);

  const sendVoiceMessage = useCallback(async (conversationId: number, audioBlob: Blob) => {
    setIsProcessingVoice(true);
    setVoiceTranscript("");

    try {
      const base64Audio = await new Promise<string>((resolve) => {
        const fileReader = new FileReader();
        fileReader.onload = () => {
          const result = fileReader.result as string;
          resolve(result.split(",")[1]);
        };
        fileReader.readAsDataURL(audioBlob);
      });

      const url = buildUrl(api.conversations.sendVoiceMessage.path, { id: conversationId });
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audio: base64Audio }),
      });

      if (!response.ok) throw new Error("Voice request failed");

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";
      let fullTranscript = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const dataStr = line.slice(6);
          if (!dataStr.trim()) continue;

          try {
            const event = JSON.parse(dataStr);
            if (event.type === "user_transcript") {
              // User's speech was transcribed
            } else if (event.type === "transcript") {
              fullTranscript += event.data;
              setVoiceTranscript(fullTranscript);
            } else if (event.type === "title") {
              queryClient.invalidateQueries({ queryKey: [api.conversations.list.path] });
              queryClient.invalidateQueries({ queryKey: [api.conversations.get.path, conversationId] });
            } else if (event.type === "done") {
              // Done streaming
            }
          } catch (e) {
            // ignore parse errors
          }
        }
      }
    } catch (error) {
      console.error("Voice message error:", error);
    } finally {
      setIsProcessingVoice(false);
      setVoiceTranscript("");
      queryClient.invalidateQueries({ queryKey: [api.conversations.get.path, conversationId] });
      queryClient.invalidateQueries({ queryKey: [api.conversations.list.path] });
    }
  }, [queryClient]);

  const handleVoiceToggle = async () => {
    if (recorder.state === "recording") {
      const blob = await recorder.stopRecording();
      if (blob.size === 0) return;
      
      let targetId = currentConvId;
      if (!targetId) {
        const newConv = await createMutation.mutateAsync("Voice Chat");
        targetId = newConv.id;
        setCurrentConvId(targetId);
      }
      
      await sendVoiceMessage(targetId, blob);
    } else {
      await recorder.startRecording();
    }
  };

  const displayMessages = [...(conversation?.messages || [])];
  
  if (isStreaming && streamedText) {
    displayMessages.push({
      id: 999999,
      conversationId: currentConvId!,
      role: "assistant",
      content: streamedText,
      createdAt: new Date().toISOString()
    });
  }

  if (isProcessingVoice && voiceTranscript) {
    displayMessages.push({
      id: 999998,
      conversationId: currentConvId!,
      role: "assistant",
      content: voiceTranscript,
      createdAt: new Date().toISOString()
    });
  }

  return (
    <div className="flex h-[100dvh] w-full bg-background overflow-hidden font-sans text-foreground">
      
      <Sidebar 
        currentId={currentConvId} 
        onSelect={(id) => setCurrentConvId(id || null)}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="flex-1 flex flex-col relative min-w-0 shadow-[-10px_0_30px_-15px_rgba(0,0,0,0.05)] z-10 bg-card dark:bg-card rounded-l-3xl">
        
        <header className="md:hidden flex items-center justify-between gap-2 p-4 bg-card/50 dark:bg-card/50 backdrop-blur-md border-b border-border/30 z-20">
          <div className="flex items-center gap-3 flex-wrap">
            <button 
              onClick={() => setSidebarOpen(true)}
              className="p-2.5 -ml-2 rounded-xl text-muted-foreground hover-elevate min-w-[44px] min-h-[44px] flex items-center justify-center"
              data-testid="button-sidebar-toggle"
            >
              <Menu size={24} />
            </button>
            <span className="font-display font-bold text-lg text-primary">Handprints</span>
          </div>
          <ThemeToggle />
        </header>

        <div className="flex-1 overflow-y-auto p-3 md:p-8 scrollbar-hide">
          <div className="w-full mx-auto flex flex-col min-h-full">
            
            {!currentConvId && !isLoading && (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-4 my-auto relative overflow-hidden bg-gradient-to-b from-muted/50 to-card dark:from-muted/20 dark:to-card">

                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                  <div className="absolute top-[5%] left-[5%] w-56 h-56 rounded-full bg-secondary/[0.1] blur-3xl" />
                  <div className="absolute bottom-[10%] right-[8%] w-72 h-72 rounded-full bg-primary/[0.08] blur-3xl" />
                  <div className="absolute top-[40%] right-[20%] w-40 h-40 rounded-full bg-secondary/[0.06] blur-2xl" />
                  <div className="absolute bottom-[30%] left-[10%] w-32 h-32 rounded-full bg-primary/[0.05] blur-2xl" />
                </div>

                <div className="relative z-10 flex flex-col items-center">
                  <motion.div 
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className="relative mb-4 md:mb-6"
                  >
                    <HandprintHero className="w-32 h-24 md:w-44 md:h-36" />
                  </motion.div>

                  <motion.div
                    initial={{ y: 15, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.15, duration: 0.5 }}
                  >
                    <h2 className="text-2xl md:text-4xl font-display font-bold text-foreground mb-2 md:mb-3" data-testid="text-welcome-title">
                      Welcome to Handprints
                    </h2>
                    <p className="text-sm md:text-lg text-muted-foreground max-w-md mx-auto mb-3 md:mb-4 leading-relaxed" data-testid="text-welcome-description">
                      Your parenting companion for every stage. From first steps to first dates — I'm here to help.
                    </p>
                    <p className="text-xs md:text-base text-muted-foreground/80 max-w-lg mx-auto mb-6 md:mb-10 leading-relaxed" data-testid="text-welcome-instructions">
                      Ask me a specific question, name a challenge you're facing, or just brain dump everything you're feeling about an issue with your child. You can type it below, or tap the mic button and just talk to me. Everything you share is held in confidence and never shared.
                    </p>
                  </motion.div>

                  <motion.div
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.3, duration: 0.5 }}
                    className="w-full max-w-xl"
                  >
                    <p className="text-xs font-semibold uppercase tracking-widest text-primary/60 mb-2 md:mb-3">Example questions</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3 w-full">
                      {[
                        { emoji: "🥦", text: "How do I get my toddler to eat vegetables?" },
                        { emoji: "🌙", text: "What's a good bedtime routine for a 4 year old?" },
                        { emoji: "🎒", text: "My 8 year old is struggling to make friends — how can I help?" },
                        { emoji: "📱", text: "How do I talk to my teen about social media?" },
                        { emoji: "😢", text: "What should I do when my child has a tantrum in public?" }
                      ].map((prompt) => (
                        <button
                          key={prompt.text}
                          onClick={() => setInputText(prompt.text)}
                          className="group/card p-3 md:p-4 bg-card/70 dark:bg-card/40 backdrop-blur-sm border border-primary/8 dark:border-white/10 rounded-2xl text-xs md:text-sm text-left hover:border-primary/30 hover:shadow-lg hover:bg-card/90 dark:hover:bg-card/60 hover:-translate-y-0.5 transition-all duration-200 text-foreground/80 hover:text-primary flex items-start gap-2 md:gap-3 min-h-[44px]"
                          data-testid={`button-prompt-${prompt.text.slice(0, 10)}`}
                        >
                          <span className="text-base md:text-lg mt-0.5 group-hover/card:scale-110 transition-transform">{prompt.emoji}</span>
                          <span>"{prompt.text}"</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </div>
              </div>
            )}

            {isLoading && currentConvId ? (
              <div className="flex items-center justify-center flex-1">
                <Loader2 className="w-8 h-8 animate-spin text-primary/50" />
              </div>
            ) : (
              <div className="mt-auto pt-6">
                <AnimatePresence initial={false}>
                  {displayMessages.map((msg, idx) => (
                    <ChatMessage 
                      key={msg.id || idx} 
                      role={msg.role as "user" | "assistant"} 
                      content={msg.content} 
                      isStreaming={(isStreaming && msg.id === 999999) || (isProcessingVoice && msg.id === 999998)}
                      onQuestionClick={handleQuestionClick}
                    />
                  ))}
                </AnimatePresence>
                
                {(isStreaming && !streamedText) && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    className="flex w-full mb-6 justify-start"
                  >
                    <div className="flex max-w-full gap-4">
                      <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center shadow-sm mt-auto bg-primary text-white">
                        <HandprintIcon size={22} />
                      </div>
                      <div className="relative px-6 py-5 rounded-3xl rounded-bl-sm bg-card border border-border/30 shadow-sm">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-2.5 h-2.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: "150ms" }} />
                          <span className="w-2.5 h-2.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: "300ms" }} />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {isProcessingVoice && !voiceTranscript && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    className="flex w-full mb-6 justify-start"
                  >
                    <div className="flex max-w-full gap-4">
                      <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center shadow-sm mt-auto bg-primary text-white">
                        <HandprintIcon size={22} />
                      </div>
                      <div className="relative px-6 py-5 rounded-3xl rounded-bl-sm bg-card border border-border/30 shadow-sm">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-2.5 h-2.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: "150ms" }} />
                          <span className="w-2.5 h-2.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: "300ms" }} />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {recorder.state === "recording" && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    className="flex gap-3 items-center p-4 text-secondary"
                  >
                    <div className="w-3 h-3 rounded-full bg-secondary animate-soft-pulse" />
                    <span className="text-sm font-medium">Recording... tap the stop button when you're done</span>
                  </motion.div>
                )}
                
                <div ref={messagesEndRef} className="h-4" />
              </div>
            )}
          </div>
        </div>

        <div className="p-3 md:p-6 bg-gradient-to-t from-card via-card to-transparent pt-6 md:pt-10">
          <div className="w-full mx-auto relative">
            <form 
              onSubmit={handleSendText}
              className="flex items-end gap-2 md:gap-3 glass-panel p-1.5 md:p-2 pl-3 md:pl-4 rounded-3xl"
            >
              <Input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="What's on your mind?"
                className="flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 h-10 md:h-12 text-sm md:text-base"
                disabled={isStreaming || recorder.state === "recording" || isProcessingVoice}
                data-testid="input-message"
              />
              
              <div className="flex items-center gap-1.5 md:gap-2 pb-0.5 pr-0.5">
                {inputText.trim() ? (
                  <Button 
                    type="submit" 
                    size="icon" 
                    className="rounded-2xl min-w-[44px] min-h-[44px]"
                    disabled={isStreaming}
                    data-testid="button-send"
                  >
                    {isStreaming ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  </Button>
                ) : (
                  <div className="relative flex items-center justify-center gap-1">
                    {recorder.state === "recording" && (
                      <div className="flex items-center gap-[3px] pointer-events-none">
                        <div className="voice-waveform-bar voice-waveform-bar-1" />
                        <div className="voice-waveform-bar voice-waveform-bar-2" />
                        <div className="voice-waveform-bar voice-waveform-bar-3" />
                      </div>
                    )}
                    <Button
                      type="button"
                      variant={recorder.state === "recording" ? "destructive" : "voice"}
                      size="icon"
                      className={cn(
                        "rounded-2xl transition-all duration-300 min-w-[44px] min-h-[44px]",
                        recorder.state === "recording" && "animate-soft-pulse scale-105"
                      )}
                      onClick={handleVoiceToggle}
                      disabled={isStreaming || isProcessingVoice}
                      data-testid="button-voice"
                    >
                      {recorder.state === "recording" ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
                    </Button>
                    {recorder.state === "recording" && (
                      <div className="flex items-center gap-[3px] pointer-events-none">
                        <div className="voice-waveform-bar voice-waveform-bar-4" />
                        <div className="voice-waveform-bar voice-waveform-bar-5" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </form>
            <p className="text-center text-[11px] text-muted-foreground mt-3 font-medium tracking-wide opacity-70">
              Handprints is an AI assistant. It provides guidance, not medical advice.
            </p>
          </div>
        </div>

      </main>
    </div>
  );
}
