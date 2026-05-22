import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { getTopic } from '../data/topics';
import { Card, Button, Muted } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import type { CardSM2, Progress } from '../data/types';

function nextSM2(card: CardSM2, quality: number): CardSM2 {
  let { ef, interval, repetitions } = card;
  ef = Math.max(1.3, ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) interval = 1;
    else if (repetitions === 2) interval = 6;
    else interval = Math.round(interval * ef);
  }
  return {
    ef,
    interval,
    repetitions,
    nextReview: Date.now() + interval * 86400000,
  };
}

export default function FlashcardsScreen({
  topicId,
  progress,
  onProgress,
}: {
  topicId: string;
  progress: Progress;
  onProgress: (p: Progress) => void;
}) {
  const topic = getTopic(topicId);
  const cards = topic.flashcards;
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const cardState = progress.cardProgress[topicId] || {};

  const dueCards = useMemo(() => {
    const now = Date.now();
    return cards.filter((c) => {
      const s = cardState[c.id];
      return !s || s.nextReview <= now;
    });
  }, [cards, cardState]);

  const displayCards = dueCards.length > 0 ? dueCards : cards;
  const current = displayCards[currentIdx % displayCards.length];

  const handleRate = (quality: number) => {
    const prev: CardSM2 = cardState[current.id] || {
      ef: 2.5,
      interval: 0,
      repetitions: 0,
      nextReview: 0,
    };
    const next = nextSM2(prev, quality);
    const newCardProgress = {
      ...progress.cardProgress,
      [topicId]: { ...cardState, [current.id]: next },
    };
    onProgress({ ...progress, cardProgress: newCardProgress });
    setFlipped(false);
    setCurrentIdx((i) => (i + 1) % displayCards.length);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{'\ud83c\udccf'} Kartochkalar</Text>
        <Muted>
          {dueCards.length > 0
            ? `${dueCards.length} ta kartochka takrorlashga tayyor`
            : `Barcha ${cards.length} ta kartochka`}{' '}
          · SM-2 algoritmi
        </Muted>
      </View>

      <TouchableOpacity onPress={() => setFlipped(!flipped)} activeOpacity={0.8}>
        <Card style={styles.flashcard}>
          <Text style={styles.flashcardLabel}>
            {flipped ? '\ud83d\udd13 Javob' : '\u2753 Savol'}
          </Text>
          <Text style={styles.flashcardText}>
            {flipped ? current.back : current.front}
          </Text>
          {!flipped && (
            <Muted style={{ marginTop: spacing.md, textAlign: 'center' }}>
              Bosing — javobni ko'ring
            </Muted>
          )}
        </Card>
      </TouchableOpacity>

      {flipped && (
        <View style={styles.rateRow}>
          <Button title="Qiyin" variant="danger" onPress={() => handleRate(1)} style={{ flex: 1 }} />
          <Button
            title="O'rtacha"
            variant="secondary"
            onPress={() => handleRate(3)}
            style={{ flex: 1 }}
          />
          <Button title="Oson" variant="primary" onPress={() => handleRate(5)} style={{ flex: 1 }} />
        </View>
      )}

      <Muted style={{ textAlign: 'center', marginTop: spacing.md }}>
        {currentIdx % displayCards.length + 1} / {displayCards.length}
      </Muted>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  hero: { marginBottom: spacing.md },
  heroTitle: {
    color: colors.text,
    fontSize: font.hero,
    fontWeight: '800',
  },
  flashcard: {
    minHeight: 200,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  flashcardLabel: {
    color: colors.textMuted,
    fontSize: font.sm,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  flashcardText: {
    color: colors.text,
    fontSize: font.xl,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 30,
  },
  rateRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
