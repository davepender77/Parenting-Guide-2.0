import { motion } from "framer-motion";
import { User } from "lucide-react";
import { cn } from "./ui/Button";
import { useRef, useCallback } from "react";
import { HandprintIcon } from "./HandprintIcon";

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  onQuestionClick?: (question: string) => void;
}

function renderInlineMarkdown(text: string): string {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  html = html.replace(/^### (.+)$/gm, '@@HEADING@@$1@@/HEADING@@');
  html = html.replace(/^## (.+)$/gm, '@@HEADING@@$1@@/HEADING@@');
  html = html.replace(/^\*\*([^*\n]+)\*\*\s*$/gm, '@@HEADING@@$1@@/HEADING@@');

  html = html.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  html = html.replace(/\[(.+?)\]\(#personalise\)/g,
    '<a href="#personalise" class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary text-white text-[13px] font-semibold no-underline hover:bg-primary/90 transition-colors cursor-pointer personalise-link shadow-sm">✨ $1</a>'
  );
  html = html.replace(/\[(.+?)\]\((.+?)\)/g,
    '<a href="$2" target="_blank" rel="noopener" class="text-primary underline underline-offset-2 decoration-primary/40 hover:decoration-primary">$1</a>'
  );

  html = html.replace(/^(\d+)[.)]\s*(.+)$/gm, '<div class="chat-list-item"><span class="chat-number">$1.</span><span>$2</span></div>');
  html = html.replace(/^[-*]\s+(.+)$/gm, '<div class="chat-list-item"><span class="chat-bullet">✓</span><span>$1</span></div>');

  html = html.replace(/\n/g, "<br />");

  let headingIndex = 0;
  html = html.replace(/((?:<br\s*\/?>)*)@@HEADING@@(.+?)@@\/HEADING@@((?:<br\s*\/?>)*)/g, (_match, _brBefore, content, _brAfter) => {
    headingIndex++;
    const divider = headingIndex > 1 ? '<hr class="chat-heading-divider" />' : '';
    const cleanContent = content.replace(/^(\d+)[.)]\s*/, '$1. ');
    return `${divider}<div class="chat-heading">${cleanContent}</div>`;
  });

  return html;
}

function makePersonaliseItemsClickable(html: string): string {
  return html.replace(
    /<div class="chat-list-item"><span class="chat-number">(\d+\.)<\/span><span>(.+?)<\/span><\/div>/g,
    (_match, num, questionText) => {
      const plainText = questionText.replace(/<[^>]*>/g, '').trim();
      const escaped = plainText.replace(/"/g, '&quot;');
      return `<div class="chat-list-item personalise-question" data-question="${escaped}" role="button" tabindex="0"><span class="chat-number">${num}</span><span>${questionText}</span><span class="personalise-arrow">&#8250;</span></div>`;
    }
  );
}

function renderMarkdown(text: string): string {
  const hrAnchorPattern = /---\n*<a id="personalise"><\/a>\n*/;
  const parts = text.split(hrAnchorPattern);

  if (parts.length >= 2) {
    const mainContent = renderInlineMarkdown(parts[0].trimEnd());

    let personaliseContent = parts[1].trim();
    const titleMatch = personaliseContent.match(/^\*\*(.+?)\*\*/);
    const title = titleMatch ? titleMatch[1] : "Let's personalise this for you";
    if (titleMatch) {
      personaliseContent = personaliseContent.slice(titleMatch[0].length).trim();
    }
    let bodyHtml = renderInlineMarkdown(personaliseContent);
    bodyHtml = makePersonaliseItemsClickable(bodyHtml);

    const cardHtml = `
      <div id="personalise" class="mt-5 rounded-2xl overflow-hidden" style="background: linear-gradient(135deg, hsl(var(--primary) / 0.08), hsl(var(--secondary) / 0.12)); border: 2px solid hsl(var(--primary) / 0.2);">
        <div style="background: linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.85));" class="px-5 py-3 flex items-center gap-2.5">
          <span class="text-xl">🤲</span>
          <span class="text-white font-bold text-[15px] tracking-tight">${title}</span>
        </div>
        <div class="px-5 py-4 text-[14px] leading-relaxed">${bodyHtml}</div>
      </div>`;

    return mainContent + cardHtml;
  }

  let html = renderInlineMarkdown(text);
  html = html.replace(/^---$/gm, '<hr class="my-4 border-primary/10" />');
  html = html.replace(/&lt;a id="personalise"&gt;&lt;\/a&gt;/g, '<span id="personalise"></span>');
  return html;
}

export function ChatMessage({ role, content, isStreaming, onQuestionClick }: ChatMessageProps) {
  const isUser = role === "user";
  const bubbleRef = useRef<HTMLDivElement>(null);

  const handleClick = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const questionEl = target.closest(".personalise-question") as HTMLElement | null;
    if (questionEl && questionEl.dataset.question) {
      e.preventDefault();
      onQuestionClick?.(questionEl.dataset.question);
      return;
    }
    if (target.classList.contains("personalise-link")) {
      e.preventDefault();
      const personaliseEl = bubbleRef.current?.querySelector("#personalise");
      if (personaliseEl) {
        personaliseEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [onQuestionClick]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={cn(
        "flex w-full mb-4 md:mb-6 group",
        isUser ? "justify-end" : "justify-start"
      )}
      data-testid={`message-${role}`}
    >
      <div className={cn(
        "flex max-w-full gap-2.5 md:gap-4",
        isUser ? "flex-row-reverse" : "flex-row"
      )}>
        
        <div className={cn(
          "flex-shrink-0 w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center shadow-sm mt-auto",
          isUser 
            ? "bg-secondary text-white" 
            : "bg-primary text-white"
        )}>
          {isUser ? <User size={20} /> : <HandprintIcon size={22} />}
        </div>

        <div 
          ref={bubbleRef}
          onClick={handleClick}
          className={cn(
            "relative px-4 py-3 md:px-6 md:py-4 rounded-3xl text-[15px] md:text-[18px] leading-[1.6] md:leading-[1.7] shadow-sm transition-all duration-300",
            isUser 
              ? "bg-primary/10 text-foreground rounded-br-sm dark:bg-primary/20" 
              : "bg-card text-foreground rounded-bl-sm border border-border/30",
            isStreaming && "animate-pulse"
          )}
        >
          {isUser ? (
            <div className="whitespace-pre-wrap font-sans">{content}</div>
          ) : (
            <div 
              className="font-sans chat-content" 
              dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }} 
            />
          )}
          
          {isStreaming && (
            <span className="inline-block w-2 h-4 ml-1 bg-primary/50 animate-pulse rounded-full" />
          )}
        </div>
      </div>
    </motion.div>
  );
}
