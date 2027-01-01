import React, { useCallback, useRef } from 'react';
import { Animated, RefreshControl, StyleSheet, Text } from 'react-native';
import { useScrollToTop } from 'expo-router';
import VocabularyListItem from '@/components/vocabulary/VocabularyListItem';

export default function VocabularyList({ words, refreshedAt, refreshing, onRefresh, emptyText }) {
  const listRef = useRef(null);
  // Pressing the Home tab while already on it
  useScrollToTop(listRef);

  const renderWordItem = useCallback(
    ({ item }) => <VocabularyListItem item={item} refreshedAt={refreshedAt} />,
    [refreshedAt]
  );

  return (
    <Animated.FlatList
      ref={listRef}
      data={words}
      keyExtractor={item => `word-${item.id}`}
      renderItem={renderWordItem}
      keyboardShouldPersistTaps="handled"
      extraData={refreshedAt}
      ListEmptyComponent={emptyText ? <Text style={styles.emptyText}>{emptyText}</Text> : null}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  emptyText: {
    marginTop: 40,
    textAlign: 'center',
    fontSize: 16,
    color: '#888',
  },
});
