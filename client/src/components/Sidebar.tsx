import { motion, AnimatePresence } from "framer-motion";
import { Plus, MessageSquare, Trash2, X, Clock } from "lucide-react";
import { Button } from "./ui/Button";
import { useConversations, useCreateConversation, useDeleteConversation } from "../hooks/use-chat";
import { cn } from "./ui/Button";
import { HandprintIcon } from "./HandprintIcon";
import { ThemeToggle } from "./ThemeToggle";

interface SidebarProps {
  currentId: number | null;
  onSelect: (id: number) => void;
  isOpen: boolean;
  onClose: () => void;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function Sidebar({ currentId, onSelect, isOpen, onClose }: SidebarProps) {
  const { data: conversations, isLoading } = useConversations();
  const createMutation = useCreateConversation();
  const deleteMutation = useDeleteConversation();

  const handleCreate = () => {
    createMutation.mutate("New Conversation", {
      onSuccess: (data) => {
        onSelect(data.id);
        if (window.innerWidth < 768) onClose();
      }
    });
  };

  const handleDelete = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this conversation?")) {
      deleteMutation.mutate(id);
      if (currentId === id) {
        onSelect(0);
      }
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-muted dark:bg-card border-r border-border/30">
      <div className="p-5 pb-4">
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-xl font-display font-bold text-primary flex items-center gap-2.5" data-testid="text-sidebar-title">
            <span className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center">
              <HandprintIcon size={20} />
            </span>
            Handprints
          </h1>
          <button 
            onClick={onClose} 
            className="md:hidden p-2.5 text-muted-foreground hover-elevate rounded-full min-w-[44px] min-h-[44px] flex items-center justify-center"
            data-testid="button-sidebar-close"
          >
            <X size={20} />
          </button>
        </div>
        <Button 
          onClick={handleCreate} 
          disabled={createMutation.isPending}
          className="w-full justify-center gap-2.5 text-[15px] shadow-sm"
          size="lg"
          data-testid="button-new-conversation"
        >
          <Plus size={18} />
          {createMutation.isPending ? "Starting..." : "New Conversation"}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-6 scrollbar-hide">
        <div className="flex items-center gap-2 px-2 mb-3 mt-2">
          <Clock size={13} className="text-muted-foreground" />
          <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest" data-testid="text-recent-label">
            Your Conversations
          </h3>
        </div>
        
        {isLoading ? (
          <div className="space-y-2 px-1">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-14 bg-black/5 dark:bg-white/5 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : conversations?.length === 0 ? (
          <div className="text-center py-8 px-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
              <MessageSquare size={20} className="text-primary/50" />
            </div>
            <p className="text-sm text-muted-foreground" data-testid="text-no-conversations">
              No conversations yet.
            </p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Ask your first question to get started!
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {conversations?.map((conv) => (
              <motion.div
                key={conv.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="group"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onSelect(conv.id);
                    if (window.innerWidth < 768) onClose();
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter") { onSelect(conv.id); if (window.innerWidth < 768) onClose(); } }}
                  className={cn(
                    "w-full flex items-start justify-between p-3.5 md:p-3 rounded-xl transition-all duration-200 text-left cursor-pointer min-h-[48px] md:min-h-0",
                    currentId === conv.id
                      ? "bg-card dark:bg-primary/20 shadow-sm border border-primary/10 dark:border-primary/30"
                      : "hover:bg-card/60 dark:hover:bg-white/5"
                  )}
                  data-testid={`button-conversation-${conv.id}`}
                >
                  <div className="flex items-start gap-3 overflow-hidden min-w-0 flex-1">
                    <div className={cn(
                      "flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center mt-0.5",
                      currentId === conv.id 
                        ? "bg-primary/10 text-primary" 
                        : "bg-black/5 dark:bg-white/10 text-muted-foreground"
                    )}>
                      <MessageSquare size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn(
                        "truncate text-[14px] leading-snug",
                        currentId === conv.id ? "text-primary font-semibold" : "text-foreground/80"
                      )}>
                        {conv.title || "New Conversation"}
                      </p>
                      <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                        {formatDate(conv.createdAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => handleDelete(e, conv.id)}
                    className="opacity-0 group-hover:opacity-100 p-2 md:p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-all flex-shrink-0 mt-0.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 flex items-center justify-center"
                    aria-label="Delete"
                    data-testid={`button-delete-${conv.id}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
      <div className="p-4 border-t border-border/30 hidden md:flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground">Theme</span>
        <ThemeToggle />
      </div>
    </div>
  );

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 md:hidden"
          />
        )}
      </AnimatePresence>

      <aside
        className={cn(
          "h-[100dvh] w-[300px] flex-shrink-0 z-50 transition-transform duration-300 ease-in-out",
          "fixed inset-y-0 left-0 md:relative md:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
