import { Post, UserProfile } from '../types';

export function canViewPost(
  post: Post | null | undefined,
  currentUser: UserProfile | null,
  followingIds: string[],
  allAccounts: UserProfile[] = [],
  options?: { includeMuted?: boolean; excludeOwnerPrivate?: boolean }
): boolean {
  if (!post || post.isArchived) return false;
  if (post.deletionStatus === 'deleted' || (post as any).deletion_status === 'deleted') {
    return false;
  }

  const isPrivate =
    post.audience === 'private' || post.privacyStatus === 'private';

  if (isPrivate) {
    if (options?.excludeOwnerPrivate) return false;
    return Boolean(currentUser && post.authorId === currentUser.uid);
  }

  if (currentUser && post.authorId === currentUser.uid) return true;

  if (currentUser?.blockedUsers?.includes(post.authorId)) return false;
  if (!options?.includeMuted && currentUser?.mutedUsers?.includes(post.authorId)) return false;

  const audience = post.audience || 'public';
  if (audience === 'public') return true;
  if (!currentUser) return false;

  if (audience === 'followers') {
    return followingIds.includes(post.authorId);
  }

  if (audience === 'close_friends') {
    const author = allAccounts.find((a) => a.uid === post.authorId) as any;
    const authorCloseFriends: string[] = Array.isArray(author?.closeFriendIds)
      ? author.closeFriendIds
      : Array.isArray((post as any).allowedCloseFriendIds)
      ? (post as any).allowedCloseFriendIds
      : [];
    if (authorCloseFriends.length > 0) {
      return authorCloseFriends.includes(currentUser.uid);
    }
    return followingIds.includes(post.authorId);
  }

  return true;
}
