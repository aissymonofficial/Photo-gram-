import { UserProfile, Post, Story, NotificationItem, Conversation, ChatMessage, Comment } from '../types';

export const SEED_USERS: UserProfile[] = [];

export const ADMIN_USER: UserProfile | null = null;

export const SEED_POSTS: Post[] = [];

export const SEED_STORIES: Story[] = [];

export const SEED_NOTIFICATIONS: NotificationItem[] = [];

export const SEED_CONVERSATIONS: Conversation[] = [];

export const SEED_MESSAGES: Record<string, ChatMessage[]> = {};

export const SEED_COMMENTS: Comment[] = [];
