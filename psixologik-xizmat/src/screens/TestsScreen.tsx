import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { getTopic } from '../data/topics';
import { Card, Button, Muted, ProgressBar } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import type { Progress } from '../data/types';

export default function TestsScreen({
  topicId,
  progress,
  onProgress,
}: {
  topicId: string;
  progress: Progress;
  onProgress: (p: Progress) => void;
}) {
  const topic = getTopic(topicId);
  const tests = topic.tests;
  const answers = progress.testAnswers[topicId] || {};
  const [showExplanation, setShowExplanation] = useState<string | null>(null);

  const answered = Object.keys(answers).length;
  const correct = tests.filter((t) => answers[t.id] === t.correctIndex).length;

  const handleAnswer = (questionId: string, optionIdx: number) => {
    if (answers[questionId] !== undefined) return;
    const newAnswers = {
      ...progress.testAnswers,
      [topicId]: { ...answers, [questionId]: optionIdx },
    };
    const newStarted = { ...progress.testStarted, [topicId]: true };
    onProgress({ ...progress, testAnswers: newAnswers, testStarted: newStarted });
    setShowExplanation(questionId);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{'\ud83d\udcdd'} Test</Text>
        <Muted>
          {answered}/{tests.length} bajarildi · {correct} to'g'ri
        </Muted>
        <ProgressBar
          progress={(answered / tests.length) * 100}
          color={colors.primary}
        />
      </View>

      {tests.map((q, qIdx) => {
        const userAnswer = answers[q.id];
        const isAnswered = userAnswer !== undefined;
        const isCorrect = userAnswer === q.correctIndex;

        return (
          <Card key={q.id}>
            <Text style={styles.qNumber}>
              {qIdx + 1}/{tests.length}
            </Text>
            <Text style={styles.qText}>{q.question}</Text>

            {q.options.map((opt, oIdx) => {
              let optStyle = styles.option;
              if (isAnswered) {
                if (oIdx === q.correctIndex) {
                  optStyle = styles.optionCorrect;
                } else if (oIdx === userAnswer && !isCorrect) {
                  optStyle = styles.optionWrong;
                }
              }

              return (
                <TouchableOpacity
                  key={oIdx}
                  onPress={() => handleAnswer(q.id, oIdx)}
                  disabled={isAnswered}
                  style={optStyle}
                >
                  <Text style={styles.optionText}>
                    {String.fromCharCode(65 + oIdx)}) {opt}
                  </Text>
                </TouchableOpacity>
              );
            })}

            {isAnswered && (showExplanation === q.id || true) && (
              <View style={styles.explanation}>
                <Text style={[styles.verdictText, { color: isCorrect ? colors.success : colors.danger }]}>
                  {isCorrect ? "\u2705 To'g'ri!" : '\u274c Noto\'g\'ri'}
                </Text>
                <Muted>{q.explanation}</Muted>
              </View>
            )}
          </Card>
        );
      })}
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
  qNumber: {
    color: colors.textMuted,
    fontSize: font.xs,
    fontWeight: '700',
    marginBottom: 4,
  },
  qText: {
    color: colors.text,
    fontSize: font.lg,
    fontWeight: '600',
    marginBottom: spacing.md,
    lineHeight: 24,
  },
  option: {
    backgroundColor: colors.cardHi,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionCorrect: {
    backgroundColor: '#10b98122',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.success,
  },
  optionWrong: {
    backgroundColor: '#ef444422',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  optionText: {
    color: colors.text,
    fontSize: font.md,
  },
  explanation: {
    marginTop: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
  },
  verdictText: {
    fontSize: font.md,
    fontWeight: '700',
    marginBottom: 4,
  },
});
