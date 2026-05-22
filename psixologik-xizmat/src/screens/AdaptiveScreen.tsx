import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { getTopic } from '../data/topics';
import { Card, Button, Muted, ProgressBar } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import { generateAdaptiveQuiz } from '../api/gemini';
import type { Progress, AdaptiveQuestion } from '../data/types';

function getWeakAreas(progress: Progress, topicId: string): string[] {
  const topic = getTopic(topicId);
  const testAnswers = progress.testAnswers[topicId] || {};
  const caseAnswers = progress.caseAnswers[topicId] || {};
  const feynmanResults = progress.feynmanResults[topicId] || {};
  const areas: string[] = [];

  topic.tests.forEach((t) => {
    if (testAnswers[t.id] !== undefined && testAnswers[t.id] !== t.correctIndex) {
      const words = t.question.split(' ').slice(0, 6).join(' ');
      areas.push(words);
    }
  });

  topic.cases.forEach((c) => {
    if (caseAnswers[c.id] !== undefined && caseAnswers[c.id] !== c.correctIndex) {
      areas.push(c.title);
    }
  });

  Object.entries(feynmanResults).forEach(([id, res]) => {
    if (res.score < 7) {
      const concept = topic.feynman.find((f) => f.id === id);
      if (concept) areas.push(concept.concept);
    }
  });

  return areas;
}

export default function AdaptiveScreen({
  progress,
  topicId,
}: {
  progress: Progress;
  topicId: string;
}) {
  const topic = getTopic(topicId);
  const weakAreas = useMemo(() => getWeakAreas(progress, topicId), [progress, topicId]);

  const [questions, setQuestions] = useState<AdaptiveQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await generateAdaptiveQuiz({
        topic: topic.title,
        context: topic.context,
        weak_areas: weakAreas,
        count: 5,
      });
      setQuestions(res.questions);
      setAnswers({});
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Xatolik');
    } finally {
      setLoading(false);
    }
  };

  const handleAnswer = (qIdx: number, optIdx: number) => {
    if (answers[qIdx] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.filter(
    (q, i) => answers[i] === q.correct_index,
  ).length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{'\ud83c\udfaf'} Adaptiv test</Text>
        <Muted>Zaif joylaringizdan shaxsiy savollar — AI tuzadi</Muted>
      </View>

      {weakAreas.length > 0 && (
        <Card>
          <Text style={styles.weakTitle}>{'\u26a0\ufe0f'} Aniqlangan zaif joylar:</Text>
          {weakAreas.slice(0, 6).map((w, i) => (
            <Text key={i} style={styles.weakItem}>
              · {w}
            </Text>
          ))}
        </Card>
      )}

      {questions.length === 0 && (
        <Button
          title={loading ? 'Savollar tuzilmoqda...' : 'Adaptiv test boshlash'}
          variant="primary"
          onPress={handleGenerate}
          disabled={loading}
        />
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      {questions.length > 0 && (
        <>
          <Muted style={{ marginBottom: spacing.md }}>
            {answeredCount}/{questions.length} bajarildi · {correctCount} to'g'ri
          </Muted>
          <ProgressBar
            progress={(answeredCount / questions.length) * 100}
            color={colors.cyan}
          />
        </>
      )}

      {questions.map((q, qIdx) => {
        const userAnswer = answers[qIdx];
        const isAnswered = userAnswer !== undefined;
        const isCorrect = userAnswer === q.correct_index;

        return (
          <Card key={qIdx} style={{ marginTop: spacing.md }}>
            <Text style={styles.qNumber}>
              {qIdx + 1}/{questions.length}
            </Text>
            <Text style={styles.qText}>{q.question}</Text>

            {q.options.map((opt, oIdx) => {
              let optStyle = styles.option;
              if (isAnswered) {
                if (oIdx === q.correct_index) optStyle = styles.optionCorrect;
                else if (oIdx === userAnswer && !isCorrect) optStyle = styles.optionWrong;
              }

              return (
                <TouchableOpacity
                  key={oIdx}
                  onPress={() => handleAnswer(qIdx, oIdx)}
                  disabled={isAnswered}
                  style={optStyle}
                >
                  <Text style={styles.optionText}>
                    {String.fromCharCode(65 + oIdx)}) {opt}
                  </Text>
                </TouchableOpacity>
              );
            })}

            {isAnswered && q.explanation && (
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

      {questions.length > 0 && answeredCount === questions.length && (
        <Button
          title="Yangi savollar generatsiya qilish"
          variant="secondary"
          onPress={handleGenerate}
          style={{ marginTop: spacing.lg }}
        />
      )}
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
  weakTitle: {
    color: colors.warning,
    fontSize: font.md,
    fontWeight: '700',
    marginBottom: 4,
  },
  weakItem: {
    color: colors.textDim,
    fontSize: font.sm,
    marginLeft: spacing.sm,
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
  error: {
    color: colors.danger,
    fontSize: font.sm,
    marginVertical: 6,
  },
});
