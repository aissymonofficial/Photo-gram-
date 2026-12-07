import { Post, UserProfile } from '../types';

export function canViewPost(
  post: Post | null | undefined,
  currentUser: UserProfile | null,
  followingIds: string[],
  allAccounts: UserProfile[] = []
): boolean {
  if (!post || post.isArchived) return false;
  if (currentUser && post.authorId === currentUser.uid) return true;

  const audience = post.audience || 'public';
  if (audience === 'public') return true;
  if (!currentUser) return false;

  if (audience === 'private') {
    return false;
  }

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
