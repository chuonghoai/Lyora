import React from 'react';
import { Link } from 'react-router-dom';
import type { TextMentionItem } from '@/features/hashtags/types/hashtag.types';
import {
  getAdminUserDetailPath,
  getClientHashtagPath,
  getClientProfilePath,
  ROUTES,
} from '@/routes/paths';
import { parseSocialTextSegments } from './socialTextParser';

export interface SocialRichTextProps {
  content: string;
  mentions?: TextMentionItem[];
  mode?: 'client' | 'admin';
  className?: string;
  onHashtagClick?: (tag: string) => void;
  onMentionClick?: (userId: string) => void;
}

export const SocialRichText: React.FC<SocialRichTextProps> = ({
  content,
  mentions,
  mode = 'client',
  className = '',
  onHashtagClick,
  onMentionClick,
}) => {
  const segments = React.useMemo(
    () => parseSocialTextSegments(content, mentions),
    [content, mentions],
  );

  if (!content) return null;

  return (
    <span className={className}>
      {segments.map((segment, index) => {
        if (segment.type === 'text') {
          return <React.Fragment key={index}>{segment.value}</React.Fragment>;
        }

        if (segment.type === 'hashtag') {
          if (onHashtagClick) {
            return (
              <button
                key={`${index}-${segment.tag}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onHashtagClick(segment.tag);
                }}
                className="inline font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-sm"
              >
                {segment.value}
              </button>
            );
          }

          const targetTo =
            mode === 'admin'
              ? `${ROUTES.ADMIN.POSTS}?hashtag=${encodeURIComponent(segment.tag)}`
              : getClientHashtagPath(segment.tag);

          return (
            <Link
              key={`${index}-${segment.tag}`}
              to={targetTo}
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-sm"
            >
              {segment.value}
            </Link>
          );
        }

        if (onMentionClick) {
          return (
            <button
              key={`${index}-${segment.userId}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMentionClick(segment.userId);
              }}
              className="inline font-semibold text-primary-active bg-secondary/50 hover:bg-secondary rounded px-1 py-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {segment.value}
            </button>
          );
        }

        const profileTo =
          mode === 'admin'
            ? getAdminUserDetailPath(segment.userId)
            : getClientProfilePath(segment.userId);

        return (
          <Link
            key={`${index}-${segment.userId}`}
            to={profileTo}
            onClick={(e) => e.stopPropagation()}
            className="font-semibold text-primary-active bg-secondary/50 hover:bg-secondary rounded px-1 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {segment.value}
          </Link>
        );
      })}
    </span>
  );
};
