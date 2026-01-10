# Tranix - AI Agent Instructions

Next.js 15 App Router application built with v0.dev for business management.

## Architecture

- **Framework**: Next.js 15 with App Router
- **Styling**: Tailwind CSS with custom theme variables
- **UI Library**: Radix UI components (configured in `components.json`)
- **Theming**: next-themes for dark/light mode support

## Key Patterns

**Theme Provider** (reference: `components/theme-provider.tsx`):
\`\`\`tsx
import { ThemeProvider } from 'next-themes'
export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}
\`\`\`

**Utility Function** (reference: `lib/utils.ts`):
\`\`\`ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export function cn(...inputs: ClassValue) {
  return twMerge(clsx(inputs))
}
\`\`\`

**Global Styles** (reference: `app/globals.css` and `styles/globals.css`):
- Custom CSS variables for colors, fonts, etc.
- Supports dark mode with `@custom-variant dark`
- Uses Geist font family

## Development Workflow

\`\`\`bash
pnpm run dev     # Start development server
pnpm run build   # Build for production
pnpm run lint    # Run ESLint
\`\`\`

## File Structure

\`\`\`
app/
  layout.tsx     # Root layout with theme provider
  page.tsx       # Home page
  globals.css    # Global styles
components/
  theme-provider.tsx  # Theme wrapper
lib/
  utils.ts       # Utility functions
styles/
  globals.css    # Additional styles
\`\`\`

## Common Conventions

- Use `cn()` utility for conditional classes
- Wrap app in `ThemeProvider` for theme support
- Follow Tailwind CSS class naming
- Use Radix UI components for consistent UI

## Quick Reference

- Theme setup: `components/theme-provider.tsx`
- Utils: `lib/utils.ts`
- Styles: `app/globals.css`
