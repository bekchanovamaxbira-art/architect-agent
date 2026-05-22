import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet } from 'react-native';
import { getTopic } from '../data/topics';
import { Card, Button, Muted, SectionTitle, Badge } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import { evaluateExplanation } from '../api/gemini';
import type { Progress, FeynmanResult } from '../data/types';

function VerdictBadge({ verdict, score }: { verdict: string; score: number }) {
  const color =
    score >= 9
      ? colors.success
      : score >= 7
        ? colors.green
        : score >= 5
          ? colors.yellow
          : colors.danger;
  return <Badge label={`${verdict} (${score}/10)`} color={color} />;
}

export default function FeynmanScreen({
  topicId,
  progress,
  onProgress,
}: {
  topicId: string;
  progress: Progress;
  onProgress: (p: Progress) => void;
}) {
  const topic = getTopic(topicId);
  const concepts = topic.feynman;
  const storedResults = progress.feynmanResults[topicId] || {};

  const evaluated = Object.keys(storedResults).length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{'\ud83e\udd16'} Feynman texnikasi</Text>
        <Muted style={{ marginTop: 6 }}>
          {evaluated}/{concepts.length} tushuncha baholandi · Grok AI baholaydi
        </Muted>
      </View>

      {concepts.map((c) => (
        <FeynmanCard
          key={c.id}
          concept={c}
          storedResult={storedResults[c.id]}
          onResult={(result) => {
            const newResults = {
              ...progress.feynmanResults,
              [topicId]: { ...storedResults, [c.id]: result },
            };
            onProgress({ ...progress, feynmanResults: newResults });
          }}
        />
      ))}
    </ScrollView>
  );
}

function FeynmanCard({
  concept,
  storedResult,
  onResult,
}: {
  concept: { id: string; concept: string; prompt: string; reference: string };
  storedResult?: FeynmanResult;
  onResult: (r: FeynmanResult) => void;
}) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FeynmanResult | null>(storedResult || null);

  const handleSubmit = async () => {
    if (!text.trim() || loading) return;
    setLoading(true);
    try {
      const res = await evaluateExplanation({
        concept: concept.concept,
        reference: concept.reference,
        explanation: text.trim(),
      });
      setResult(res);
      onResult(res);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <SectionTitle>{concept.concept}</SectionTitle>
      <Muted>{concept.prompt}</Muted>

      {result ? (
        <View style={styles.resultBox}>
          <VerdictBadge verdict={result.verdict} score={result.score} />
          <Text style={styles.source}>
            {result.source === 'grok' || result.source === 'gemini'
              ? '\ud83e\udd16 Grok AI'
              : '\u2699\ufe0f Local'}
          </Text>
          <Text style={styles.feedback}>{result.feedback}</Text>
          {result.strengths.length > 0 && (
            <View style={styles.list}>
              <Text style={styles.listTitle}>{'\ud83d\udcaa'} Kuchli:</Text>
              {result.strengths.map((s, i) => (
                <Text key={i} style={styles.listItem}>
                  · {s}
                </Text>
              ))}
            </View>
          )}
          {result.missing.length > 0 && (
            <View style={styles.list}>
              <Text style={styles.listTitle}>{'\u26a0\ufe0f'} Yetishmaydi:</Text>
              {result.missing.map((m, i) => (
                <Text key={i} style={styles.listItem}>
                  · {m}
                </Text>
              ))}
            </View>
          )}
          <Button
            title="Qayta yozish"
            variant="secondary"
            small
            onPress={() => {
              setResult(null);
              setText('');
            }}
            style={{ marginTop: spacing.sm }}
          />
        </View>
      ) : (
        <View style={styles.inputArea}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="O'z so'zlaringiz bilan tushuntiring..."
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={5}
          />
          <Button
            title={loading ? 'Baholanmoqda...' : 'Baholash'}
            variant="primary"
            onPress={handleSubmit}
            disabled={loading || !text.trim()}
          />
        </View>
      )}
    </Card>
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
  inputArea: { marginTop: spacing.md, gap: spacing.sm },
  input: {
    backgroundColor: colors.bg,
    color: colors.text,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: font.md,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  resultBox: { marginTop: spacing.md, gap: 6 },
  source: {
    color: colors.textMuted,
    fontSize: font.xs,
  },
  feedback: {
    color: colors.textDim,
    fontSize: font.md,
    lineHeight: 22,
  },
  list: { marginTop: 4 },
  listTitle: {
    color: colors.text,
    fontSize: font.sm,
    fontWeight: '700',
  },
  listItem: {
    color: colors.textDim,
    fontSize: font.sm,
    marginLeft: spacing.sm,
  },
});
