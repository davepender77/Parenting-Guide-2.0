# Handprints - AI Parenting Assistant

## Overview
Handprints is a warm, friendly AI-powered parenting assistant app. Parents can type or speak their parenting questions and receive empathetic, evidence-based guidance for children of all ages.

## Architecture
- **Frontend**: React + Vite with Tailwind CSS, wouter for routing, TanStack Query for data fetching
- **Backend**: Express.js with SSE streaming for real-time AI responses
- **Database**: PostgreSQL via Drizzle ORM
- **AI**: OpenAI via Replit AI Integrations (gpt-5.2 for text, gpt-4.1-nano for title generation, gpt-audio for voice)

## Key Files
- `shared/schema.ts` - Database schema (conversations, messages tables)
- `shared/routes.ts` - API contract definitions
- `server/routes.ts` - Backend API routes with streaming + auto title generation
- `server/storage.ts` - Database storage layer (includes updateConversation)
- `server/db.ts` - Database connection
- `client/src/pages/ChatPage.tsx` - Main chat interface (welcome page + chat + mobile responsive)
- `client/src/components/Sidebar.tsx` - Conversation sidebar with auto-generated titles
- `client/src/components/ChatMessage.tsx` - Chat message bubble with markdown rendering + interactive personalise questions
- `client/src/components/HandprintIcon.tsx` - HandprintIcon (small, for avatars) and HandprintHero (welcome page)
- `client/src/hooks/use-chat.ts` - Chat data hooks with smooth character-by-character SSE streaming
- `client/src/components/ui/Button.tsx` - Custom Button component with `cn` utility
- `client/src/components/ui/Input.tsx` - Custom Input component

## API Endpoints
- `GET /api/conversations` - List all conversations
- `GET /api/conversations/:id` - Get conversation with messages
- `POST /api/conversations` - Create new conversation
- `PATCH /api/conversations/:id` - Update conversation title
- `DELETE /api/conversations/:id` - Delete conversation
- `POST /api/conversations/:id/messages/text` - Send text message (SSE streaming response, auto-generates title on first message)
- `POST /api/conversations/:id/messages/voice` - Send voice message (SSE streaming with audio)

## Features
- **Smooth streaming**: Character-by-character token reveal (3 chars/frame) via requestAnimationFrame for calm, non-jerky output
- **Auto titles**: After first AI response, gpt-4.1-nano generates a 3-5 word descriptive title for the sidebar
- **Interactive personalise**: Follow-up questions in the personalise card are clickable — clicking sends them as a new message
- **Mobile optimized**: Responsive layout with thumb-friendly 44px+ tap targets, compact padding, smaller text on mobile
- **Markdown rendering**: Custom renderer with styled headings (teal box), check mark bullets, numbered lists (1. format), dotted section dividers
- **Voice input**: Speech-to-text via gpt-4o-mini-transcribe, with recording indicator

## Design
- Bolder warm color palette: warmer cream background, deeper teal primary (168 45% 35%), rich amber secondary (28 80% 58%)
- Original color scheme preserved as CSS comment in index.css for reference
- Fonts: DM Sans (body), Outfit (headings)
- Glass-morphism effects, rounded corners, gentle animations
- Sandy gradient welcome page with handprint hero image
- Chat headings use CSS variables (--primary) for automatic theming
- All heading/bullet/number colors derive from CSS variables for easy scheme changes

## User Preferences
- Prefers warm, calm aesthetic with bold accents
- Wants clear instructional text for first-time users
- Prefers check mark (✓) bullets over circles/squares
- Numbered lists use "1." format (not "1)" or "1 |")
- Tight spacing between list items, breathing room around headings
- Dotted dividers between sections
