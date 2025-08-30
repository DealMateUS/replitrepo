# DealMate - Real Estate Lead Management Platform

## Overview

DealMate is a comprehensive real estate platform that connects homeowners looking to sell properties with real estate professionals and buyers. The application features a dual-sided marketplace where homeowners can submit property information, professionals (agents and wholesalers) can manage leads and track deals, and buyers can browse available properties. Built with a modern full-stack architecture, it provides seamless property submission workflows, lead management capabilities, and marketplace functionality for the real estate industry.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript for type safety and modern development practices
- **Routing**: Wouter for lightweight client-side routing
- **UI Components**: Shadcn/ui component library built on Radix UI primitives for accessibility and customization
- **Styling**: Tailwind CSS with CSS custom properties for theming and responsive design
- **State Management**: TanStack Query (React Query) for server state management and caching
- **Form Handling**: React Hook Form with Zod validation for type-safe form management
- **Build Tool**: Vite for fast development and optimized production builds

### Backend Architecture
- **Runtime**: Node.js with Express.js framework for RESTful API development
- **Language**: TypeScript throughout the stack for consistency and type safety
- **Database ORM**: Drizzle ORM for type-safe database operations and schema management
- **Session Management**: Express-session with PostgreSQL store for persistent user sessions
- **File Uploads**: Uppy integration with support for Google Cloud Storage and AWS S3
- **Development**: Hot module replacement and error overlay for enhanced developer experience

### Authentication & Authorization
- **Provider**: Replit Auth using OpenID Connect (OIDC) for secure authentication
- **Session Storage**: PostgreSQL-backed sessions with configurable TTL
- **Role-based Access**: Support for homeowner, agent, wholesaler, and buyer roles with appropriate permissions
- **Security**: HTTP-only cookies, CSRF protection, and secure session configuration

### Database Design
- **Primary Database**: PostgreSQL with Neon serverless driver for scalability
- **Schema Management**: Drizzle Kit for migrations and schema versioning
- **Core Entities**: 
  - Users with role-based access control
  - Properties with detailed location and condition information
  - Leads with status tracking and professional assignment
  - Marketplace listings for buyer browsing
  - Buyer profiles for matching and preferences
  - Referral tracking and closing management
- **Relationships**: Foreign key constraints ensuring data integrity across related entities

### API Architecture
- **Design Pattern**: RESTful API with consistent resource-based endpoints
- **Data Validation**: Zod schemas shared between frontend and backend for type safety
- **Error Handling**: Centralized error middleware with appropriate HTTP status codes
- **Logging**: Request/response logging with performance metrics
- **File Storage**: Abstract storage interface supporting multiple cloud providers

## External Dependencies

### Core Infrastructure
- **Database**: Neon PostgreSQL serverless database for managed hosting and scaling
- **Authentication**: Replit Auth service for user authentication and session management
- **File Storage**: Google Cloud Storage and AWS S3 integration for property images and documents

### Development & Build Tools
- **Package Manager**: npm with lock file for dependency management
- **Bundler**: Vite for development server and production builds
- **Build Target**: ESBuild for server-side TypeScript compilation
- **Deployment**: Production-ready with static file serving and API routing

### UI & Component Libraries
- **Design System**: Shadcn/ui components providing consistent design patterns
- **Icons**: Lucide React for scalable vector icons
- **Form Components**: React Hook Form ecosystem for form validation and submission
- **Upload Interface**: Uppy dashboard for drag-and-drop file uploads with cloud storage integration

### Data & State Management
- **API Client**: TanStack Query for caching, synchronization, and optimistic updates
- **Validation**: Zod for runtime type checking and schema validation
- **Database**: Drizzle ORM with PostgreSQL dialect for type-safe database operations