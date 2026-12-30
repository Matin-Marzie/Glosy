import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { DARK_COLORS } from '@/constants/App';
import { formatCompactNumber } from '@/utils/formatCompactNumber';

interface ProfileStatsProps {
  isDark: boolean;
  // Each tile shows only when its value is given, so another user's public
  // profile can show just their streak and XP.
  streak?: number;
  flag?: string;
  level?: string;
  xp?: number;
  coins?: number;
  energy?: number;
}

export function ProfileStats({ isDark, streak, flag, level, xp, coins, energy }: ProfileStatsProps) {
  const cardStyle = [styles.card, isDark && { backgroundColor: DARK_COLORS.surface }];
  const statValueStyle = [styles.statValue, isDark && { color: DARK_COLORS.text }];
  const statLabelStyle = [styles.statLabel, isDark && { color: DARK_COLORS.textSecondary }];
  const dividerStyle = [styles.statDivider, isDark && { backgroundColor: DARK_COLORS.border }];

  const tiles = [
    streak !== undefined && { key: 'streak', icon: '🔥', value: formatCompactNumber(streak), label: 'Streak' },
    level !== undefined && { key: 'level', icon: flag || '🏳️', value: level, label: 'Level' },
    xp !== undefined && { key: 'xp', icon: '⭐', value: formatCompactNumber(xp), label: 'XP' },
    coins !== undefined && { key: 'coins', icon: '🪙', value: formatCompactNumber(coins), label: 'Coins' },
    energy !== undefined && { key: 'energy', icon: '⚡', value: formatCompactNumber(energy), label: 'Energy' },
  ].filter((tile): tile is { key: string; icon: string; value: string; label: string } => !!tile);

  return (
    <View style={cardStyle}>
      {tiles.map((tile, i) => (
        <React.Fragment key={tile.key}>
          {i > 0 && <View style={dividerStyle} />}
          <View style={styles.statTile}>
            <Text style={styles.statIcon}>{tile.icon}</Text>
            <Text style={statValueStyle}>{tile.value}</Text>
            <Text style={statLabelStyle}>{tile.label}</Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 18,
    marginBottom: 20,
    marginHorizontal: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  statTile: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#eee',
  },
  statIcon: {
    fontSize: 20,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
  },
  statLabel: {
    fontSize: 11,
    color: '#999',
    textTransform: 'uppercase',
  },
});
