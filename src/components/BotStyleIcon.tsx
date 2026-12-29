import React from 'react';
import {
  Anchor,
  Compass,
  Crown,
  Flame,
  Gem,
  Hourglass,
  Map as MapIcon,
  Shield,
  Swords,
  Zap,
} from 'lucide-react';
import type { BotStyleIconKey } from '../utils/botSelector';

interface BotStyleIconProps {
  iconKey: BotStyleIconKey;
  className?: string;
}

export const BotStyleIcon: React.FC<BotStyleIconProps> = ({ iconKey, className = 'w-4 h-4' }) => {
  switch (iconKey) {
    case 'crown':
      return <Crown className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'gem':
      return <Gem className={className} />;
    case 'map':
      return <MapIcon className={className} />;
    case 'swords':
      return <Swords className={className} />;
    case 'hourglass':
      return <Hourglass className={className} />;
    case 'anchor':
      return <Anchor className={className} />;
  }
};
