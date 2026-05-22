import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Card, Button, Muted, ProgressBar } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import type { YakuniyQuestion } from '../data/subjects';

export default function YakuniyTestScreen({
  subjectTitle,
  questions,
  savedAnswers,
  onSaveAnswers,
}: {
  subjectTitle: string;
  questions: YakuniyQuestion[];
  savedAnswers: Record<string, number>;
  onSaveAnswers: (answers: Record<string, number>) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>(savedAnswers);

  const answered = Object.keys(answers).length;
  const correct = questions.filter((q) => answers[q.id] === q.correctIndex).length;
  const finished = answered === questions.length;

  const handleAnswer = (questionId: string, optionIdx: number) => {
    if (answers[questionId] !== undefined) return;
    const newAnswers = { ...answers, [questionId]: optionIdx };
    setAnswers(newAnswers);
    onSaveAnswers(newAnswers);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{'\ud83c\udf93'} Yakuniy nazorat</Text>
        <Text style={styles.subjectTitle}>{subjectTitle}</Text>
        <Muted>
          {answered}/{questions.length} bajarildi · {correct} to'g'ri
          {finished ? ` · ${Math.round((correct / questions.length) * 100)}%` : ''}
        </Muted>
        <ProgressBar
          progress={(answered / questions.length) * 100}
          color={finished ? (correct / questions.length >= 0.7 ? colors.success : colors.danger) : colors.primary}
        />
      </View>

      {finished && (
        <Card style={{ alignItems: 'center', marginBottom: spacing.lg }}>
          <Text style={{ fontSize: 48 }}>
            {correct / questions.length >= 0.86
              ? '\ud83c\udfc6'
              : correct / questions.length >= 0.7
                ? '\ud83c\udf1f'
                : correct / questions.length >= 0.55
                  ? '\ud83d\udcaa'
                  : '\ud83d\udcda'}
          </Text>
          <Text style={styles.scoreText}>
            {correct}/{questions.length} ({Math.round((correct / questions.length) * 100)}%)
          </Text>
          <Muted>
            {correct / questions.length >= 0.86
              ? "A'lo natija!"
              : correct / questions.length >= 0.7
                ? 'Yaxshi natija!'
                : correct / questions.length >= 0.55
                  ? 'Qoniqarli natija'
                  : "Ko'proq tayyorlanish kerak"}
          </Muted>
        </Card>
      )}

      {questions.map((q, qIdx) => {
        const userAnswer = answers[q.id];
        const isAnswered = userAnswer !== undefined;
        const isCorrect = userAnswer === q.correctIndex;

        return (
          <Card key={q.id}>
            <Text style={styles.qNumber}>
              {qIdx + 1}/{questions.length}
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

            {isAnswered && (
              <View style={styles.explanation}>
                <Text
                  style={[styles.verdictText, { color: isCorrect ? colors.success : colors.danger }]}
                >
                  {isCorrect ? "\u2705 To'g'ri!" : "\u274c Noto'g'ri"}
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
  subjectTitle: {
    color: colors.primary,
    fontSize: font.lg,
    fontWeight: '600',
    marginBottom: 4,
  },
  scoreText: {
    color: colors.text,
    fontSize: font.xxl,
    fontWeight: '800',
    marginTop: spacing.sm,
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
