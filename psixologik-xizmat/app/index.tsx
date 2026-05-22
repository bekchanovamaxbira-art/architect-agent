import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { colors, spacing, radius, font } from '../src/theme';
import { Card, Button, Muted, SectionTitle, ProgressBar, Badge } from '../src/components/ui';
import { topics, getTopic, subjectTitle, ALL_TOPIC_IDS } from '../src/data/topics';
import {
  emptyProgress,
  loadProgress,
  saveProgress,
  hasProfile,
  bumpStreak,
} from '../src/utils/progress';
import type { Progress } from '../src/data/types';
import { subjects, getSubject } from '../src/data/subjects';
import YakuniyTestScreen from '../src/screens/YakuniyTestScreen';
import TheoryScreen from '../src/screens/TheoryScreen';
import FlashcardsScreen from '../src/screens/FlashcardsScreen';
import TestsScreen from '../src/screens/TestsScreen';
import CasesScreen from '../src/screens/CasesScreen';
import FeynmanScreen from '../src/screens/FeynmanScreen';
import TutorScreen from '../src/screens/TutorScreen';
import AdaptiveScreen from '../src/screens/AdaptiveScreen';

const MAIN_TABS = [
  { key: 'home', emoji: '\ud83c\udfe0', label: 'Bosh' },
  { key: 'subjects', emoji: '\ud83d\udcda', label: 'Fanlar' },
  { key: 'final', emoji: '\ud83c\udf93', label: 'Yakuniy' },
  { key: 'results', emoji: '\ud83d\udcca', label: 'Natija' },
  { key: 'leaderboard', emoji: '\ud83c\udfc6', label: 'Reyting' },
];

const SUB_TABS = [
  { key: 'theory', emoji: '\ud83d\udca1', label: 'Nazariya' },
  { key: 'cards', emoji: '\ud83c\udccf', label: 'Kartochka' },
  { key: 'tests', emoji: '\ud83d\udcdd', label: 'Test' },
  { key: 'cases', emoji: '\ud83c\udfad', label: 'Case' },
  { key: 'feynman', emoji: '\ud83e\udd16', label: 'Feynman' },
  { key: 'tutor', emoji: '\ud83d\udcac', label: 'AI Tutor' },
  { key: 'adaptive', emoji: '\ud83c\udfaf', label: 'Adaptiv' },
];

function getTopicScore(p: Progress, topicId: string): number {
  const topic = getTopic(topicId);
  const testAns = p.testAnswers[topicId] || {};
  const caseAns = p.caseAnswers[topicId] || {};
  const testCorrect = topic.tests.filter((t) => testAns[t.id] === t.correctIndex).length;
  const caseCorrect = topic.cases.filter((c) => caseAns[c.id] === c.correctIndex).length;
  const testScore = Math.min(testCorrect, 15);
  const caseScore = Math.min(caseCorrect * 3, 15);
  const feynmanResults = p.feynmanResults[topicId] || {};
  let feynmanScore = 0;
  Object.values(feynmanResults).forEach((r) => {
    feynmanScore += Math.min(r.score, 10);
  });
  feynmanScore = Math.min(feynmanScore, 30);
  return testScore + caseScore + feynmanScore;
}

export default function App() {
  const [progress, setProgress] = useState<Progress>(() => emptyProgress());
  const [ready, setReady] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [subTab, setSubTab] = useState('theory');
  const [selectedYakuniy, setSelectedYakuniy] = useState<string | null>(null);
  const [selectedSubjectForTopics, setSelectedSubjectForTopics] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const p = await loadProgress();
      const bumped = bumpStreak(p);
      setProgress(bumped);
      setReady(true);
      if (bumped !== p) saveProgress(bumped);
      if (!hasProfile(bumped)) setShowProfile(true);
    })();
  }, []);

  const updateProgress = (p: Progress) => {
    setProgress(p);
    saveProgress(p);
  };

  const openTopic = (id: string) => {
    setSelectedTopic(id);
    setSubTab('theory');
  };

  const closeTopic = () => setSelectedTopic(null);

  // Warn before navigating away from incomplete test/case
  const isTestInProgress = useMemo(() => {
    if (!selectedTopic) return false;
    if (subTab !== 'tests' && subTab !== 'cases') return false;
    const topic = getTopic(selectedTopic);
    if (subTab === 'tests') {
      const ans = progress.testAnswers[selectedTopic] || {};
      const started = progress.testStarted?.[selectedTopic] || Object.keys(ans).length > 0;
      const finished = Object.keys(ans).length === topic.tests.length;
      return started && !finished;
    }
    const ans = progress.caseAnswers[selectedTopic] || {};
    const started = progress.caseStarted?.[selectedTopic] || Object.keys(ans).length > 0;
    const finished = Object.keys(ans).length === topic.cases.length;
    return started && !finished;
  }, [selectedTopic, subTab, progress]);

  if (!ready) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: colors.text, fontSize: font.xl }}>
          {'\ud83e\udde0'} Yuklanmoqda...
        </Text>
      </View>
    );
  }

  // Profile form
  if (showProfile) {
    return <ProfileForm progress={progress} onSave={(p) => { updateProgress(p); setShowProfile(false); }} />;
  }

  // Yakuniy test view
  if (selectedYakuniy) {
    const sub = getSubject(selectedYakuniy);
    const savedKey = `yakuniy_${selectedYakuniy}` as keyof Progress;
    const savedAnswers = (progress as Record<string, unknown>)[`yakuniy_${selectedYakuniy}`] as Record<string, number> || {};
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => setSelectedYakuniy(null)}>
            <Text style={styles.backBtn}>{'\u2190'} Orqaga</Text>
          </TouchableOpacity>
          <Text style={styles.topBarTitle} numberOfLines={1}>
            {'\ud83c\udf93'} {sub.title}
          </Text>
        </View>
        <YakuniyTestScreen
          subjectTitle={sub.title}
          questions={sub.yakuniyTests}
          savedAnswers={savedAnswers}
          onSaveAnswers={(answers) => {
            updateProgress({ ...progress, [`yakuniy_${selectedYakuniy}`]: answers } as Progress);
          }}
        />
      </View>
    );
  }

  // Topic detail view
  if (selectedTopic) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => {
              if (isTestInProgress) {
                closeTopic();
              } else {
                closeTopic();
              }
            }}
          >
            <Text style={styles.backBtn}>{'\u2190'} Orqaga</Text>
          </TouchableOpacity>
          <Text style={styles.topBarTitle} numberOfLines={1}>
            {getTopic(selectedTopic).short}: {getTopic(selectedTopic).title}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.subTabs}>
          {SUB_TABS.map((t) => (
            <TouchableOpacity
              key={t.key}
              onPress={() => setSubTab(t.key)}
              style={[styles.subTab, subTab === t.key && styles.subTabActive]}
            >
              <Text style={styles.subTabText}>
                {t.emoji} {t.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {subTab === 'theory' && <TheoryScreen topicId={selectedTopic} />}
        {subTab === 'cards' && (
          <FlashcardsScreen
            topicId={selectedTopic}
            progress={progress}
            onProgress={updateProgress}
          />
        )}
        {subTab === 'tests' && (
          <TestsScreen
            topicId={selectedTopic}
            progress={progress}
            onProgress={updateProgress}
          />
        )}
        {subTab === 'cases' && (
          <CasesScreen
            topicId={selectedTopic}
            progress={progress}
            onProgress={updateProgress}
          />
        )}
        {subTab === 'feynman' && (
          <FeynmanScreen
            topicId={selectedTopic}
            progress={progress}
            onProgress={updateProgress}
          />
        )}
        {subTab === 'tutor' && <TutorScreen topicId={selectedTopic} />}
        {subTab === 'adaptive' && (
          <AdaptiveScreen progress={progress} topicId={selectedTopic} />
        )}
      </View>
    );
  }

  // Main tabs
  return (
    <View style={styles.container}>
      {activeTab === 'home' && (
        <HomeTab progress={progress} onOpenTopic={openTopic} />
      )}
      {activeTab === 'subjects' && (
        <SubjectsTab progress={progress} onOpenTopic={openTopic} onOpenYakuniy={(id) => setSelectedYakuniy(id)} />
      )}
      {activeTab === 'final' && <FinalTab progress={progress} onOpenYakuniy={(id) => setSelectedYakuniy(id)} />}
      {activeTab === 'results' && <ResultsTab progress={progress} />}
      {activeTab === 'leaderboard' && <LeaderboardTab progress={progress} />}

      <View style={styles.tabBar}>
        {MAIN_TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            onPress={() => setActiveTab(t.key)}
            style={[styles.tab, activeTab === t.key && styles.tabActive]}
          >
            <Text style={styles.tabEmoji}>{t.emoji}</Text>
            <Text
              style={[
                styles.tabLabel,
                activeTab === t.key && styles.tabLabelActive,
              ]}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// === Profile Form ===
function ProfileForm({
  progress,
  onSave,
}: {
  progress: Progress;
  onSave: (p: Progress) => void;
}) {
  const [familiya, setFamiliya] = useState(progress.familiya);
  const [ism, setIsm] = useState(progress.ism);
  const [sharif, setSharif] = useState(progress.sharif);
  const [guruh, setGuruh] = useState(progress.guruh);
  const [yonalish, setYonalish] = useState(progress.yonalish);

  const canSave = familiya.trim() && ism.trim() && guruh.trim() && yonalish.trim();

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={{ alignItems: 'center', marginBottom: spacing.xl }}>
        <Text style={{ fontSize: 48 }}>{'\ud83e\udde0'}</Text>
        <Text style={styles.heroTitle}>Psixologik Xizmat</Text>
        <Muted>
          Ta'lim muassasalarida psixologik xizmat — interaktiv o'quv platforma
        </Muted>
      </View>

      <Card>
        <SectionTitle>{'\ud83d\udc4b'} Xush kelibsiz!</SectionTitle>
        <Muted>
          Davom etish uchun ma'lumotlaringizni kiriting. Bu sizning reytingda va
          sertifikatda chiqadi.
        </Muted>

        <View style={styles.formField}>
          <Text style={styles.fieldLabel}>
            {'\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc66'}Familiya{' '}
            <Text style={{ color: colors.danger }}>*</Text>
          </Text>
          <TextInput
            style={styles.fieldInput}
            value={familiya}
            onChangeText={setFamiliya}
            placeholder="Masalan: Karimov"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <View style={styles.formField}>
          <Text style={styles.fieldLabel}>
            {'\ud83e\uddcd'}Ism <Text style={{ color: colors.danger }}>*</Text>
          </Text>
          <TextInput
            style={styles.fieldInput}
            value={ism}
            onChangeText={setIsm}
            placeholder="Masalan: Asliddin"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <View style={styles.formField}>
          <Text style={styles.fieldLabel}>
            {'\u270d\ufe0f'}Sharif (otasining ismi)
          </Text>
          <TextInput
            style={styles.fieldInput}
            value={sharif}
            onChangeText={setSharif}
            placeholder="Masalan: Bahodirovich"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <View style={styles.formField}>
          <Text style={styles.fieldLabel}>
            {'\ud83c\udfeb'}Gurux{' '}
            <Text style={{ color: colors.danger }}>*</Text>
          </Text>
          <TextInput
            style={styles.fieldInput}
            value={guruh}
            onChangeText={setGuruh}
            placeholder="Masalan: 22-PSX-04"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <View style={styles.formField}>
          <Text style={styles.fieldLabel}>
            {'\ud83e\udded'}Yo'nalish{' '}
            <Text style={{ color: colors.danger }}>*</Text>
          </Text>
          <TextInput
            style={styles.fieldInput}
            value={yonalish}
            onChangeText={setYonalish}
            placeholder="Masalan: Psixologiya"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <Button
          title="Davom etish \u2192"
          variant="primary"
          onPress={() =>
            onSave({
              ...progress,
              familiya: familiya.trim(),
              ism: ism.trim(),
              sharif: sharif.trim(),
              guruh: guruh.trim(),
              yonalish: yonalish.trim(),
            })
          }
          disabled={!canSave}
          style={{ marginTop: spacing.md }}
        />
      </Card>

      <Card>
        <SectionTitle>{'\ud83d\udcda'} Ilovada nima bor?</SectionTitle>
        {[
          ['\ud83d\udcd6', "Nazariya — strukturalashgan, qisqa, mavzu bo'yicha"],
          ['\ud83c\udccf', 'Spaced Repetition Kartochkalar (SM-2)'],
          ['\ud83d\udcdd', '15 ta test — har javobdan keyin tushuntirish'],
          ['\ud83c\udfad', '5 ta Case Study — real holatlar'],
          ['\ud83e\udd16', 'Feynman texnikasi — AI baholash'],
          ['\ud83d\udcac', 'AI Tutor — Grok bilan chat'],
          ['\ud83c\udfaf', 'Adaptiv test — zaif joylaringizdan shaxsiy savollar'],
          ['\ud83c\udfc6', "Reyting — sizning bahoyingiz va o'rningiz"],
        ].map(([emoji, text]) => (
          <View key={text} style={styles.featureRow}>
            <Text style={{ fontSize: 20 }}>{emoji}</Text>
            <Muted style={{ flex: 1 }}>{text}</Muted>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

// === Home Tab ===
function HomeTab({
  progress,
  onOpenTopic,
}: {
  progress: Progress;
  onOpenTopic: (id: string) => void;
}) {
  const totalScore = ALL_TOPIC_IDS.reduce(
    (sum, id) => sum + getTopicScore(progress, id),
    0,
  );

  return (
    <ScrollView style={styles.tabContent} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
        <Text style={{ fontSize: 48 }}>{'\ud83e\udde0'}</Text>
        <Text style={styles.heroTitle}>Psixologik Xizmat</Text>
        <Muted>{subjectTitle}</Muted>
      </View>

      <Card>
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{progress.streak}</Text>
            <Muted>Streak</Muted>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{totalScore}</Text>
            <Muted>Ball</Muted>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{ALL_TOPIC_IDS.length}</Text>
            <Muted>Mavzu</Muted>
          </View>
        </View>
      </Card>

      <SectionTitle>{'\ud83d\udcda'} Mavzular</SectionTitle>
      {topics.map((t) => {
        const score = getTopicScore(progress, t.id);
        return (
          <TouchableOpacity key={t.id} onPress={() => onOpenTopic(t.id)}>
            <Card>
              <View style={styles.topicRow}>
                <Text style={{ fontSize: 28 }}>{t.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topicTitle}>{t.short}: {t.title}</Text>
                  <Muted>{t.subtitle}</Muted>
                  <ProgressBar progress={Math.min(100, (score / 60) * 100)} color={t.color} />
                </View>
              </View>
            </Card>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

// === Subjects Tab ===
function SubjectsTab({
  progress,
  onOpenTopic,
  onOpenYakuniy,
}: {
  progress: Progress;
  onOpenTopic: (id: string) => void;
  onOpenYakuniy: (id: string) => void;
}) {
  return (
    <ScrollView style={styles.tabContent} contentContainerStyle={{ padding: spacing.lg }}>
      <Text style={styles.heroTitle}>{'\ud83d\udcda'} Fanlar</Text>
      <Muted style={{ marginBottom: spacing.lg }}>Barcha fanlar ro'yxati</Muted>

      {subjects.map((sub) => (
        <Card key={sub.id} style={{ borderLeftWidth: 3, borderLeftColor: sub.color }}>
          <Text style={{ fontSize: 24 }}>{sub.emoji}</Text>
          <Text style={[styles.topicTitle, { marginTop: 4 }]}>
            {sub.title}
          </Text>
          {sub.hasMavzular && (
            <Muted>{topics.length} mavzu · nazariya, test, case study, Feynman, AI Tutor</Muted>
          )}
          {!sub.hasMavzular && (
            <Muted>{sub.yakuniyTests.length} ta yakuniy nazorat testi</Muted>
          )}
          <View style={[styles.topicMeta, { marginTop: spacing.sm }]}>
            {sub.hasMavzular && (
              <>
                {topics.map((t) => (
                  <Button
                    key={t.id}
                    title={`${t.emoji} ${t.short}`}
                    small
                    variant="secondary"
                    onPress={() => onOpenTopic(t.id)}
                  />
                ))}
              </>
            )}
            <Button
              title={'\ud83c\udf93 Yakuniy nazorat'}
              small
              variant="primary"
              onPress={() => onOpenYakuniy(sub.id)}
              disabled={!sub.hasMavzular && sub.yakuniyTests.length === 0}
            />
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

// === Final Tab ===
function FinalTab({ progress, onOpenYakuniy }: { progress: Progress; onOpenYakuniy: (id: string) => void }) {
  return (
    <ScrollView style={styles.tabContent} contentContainerStyle={{ padding: spacing.lg }}>
      <Text style={styles.heroTitle}>{'\ud83c\udf93'} Yakuniy nazorat</Text>
      <Muted style={{ marginBottom: spacing.lg }}>
        Har bir fan bo'yicha yakuniy nazorat testlari
      </Muted>

      {subjects.map((sub) => {
        const yakuniyKey = `yakuniy_${sub.id}`;
        const answers = (progress as Record<string, unknown>)[yakuniyKey] as Record<string, number> || {};
        const answeredCount = Object.keys(answers).length;
        const totalCount = sub.yakuniyTests.length;
        const correctCount = sub.yakuniyTests.filter((q) => answers[q.id] === q.correctIndex).length;

        return (
          <TouchableOpacity key={sub.id} onPress={() => onOpenYakuniy(sub.id)}>
            <Card style={{ borderLeftWidth: 3, borderLeftColor: sub.color }}>
              <View style={styles.topicRow}>
                <Text style={{ fontSize: 28 }}>{sub.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topicTitle}>{sub.title}</Text>
                  {totalCount > 0 ? (
                    <>
                      <Muted>
                        {answeredCount}/{totalCount} bajarildi · {correctCount} to'g'ri
                        {answeredCount === totalCount ? ` · ${Math.round((correctCount / totalCount) * 100)}%` : ''}
                      </Muted>
                      <ProgressBar progress={(answeredCount / totalCount) * 100} color={sub.color} />
                    </>
                  ) : (
                    <Muted>Tez kunda...</Muted>
                  )}
                </View>
              </View>
            </Card>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

// === Results Tab ===
function ResultsTab({ progress }: { progress: Progress }) {
  return (
    <ScrollView style={styles.tabContent} contentContainerStyle={{ padding: spacing.lg }}>
      <Text style={styles.heroTitle}>{'\ud83d\udcca'} Natijalar</Text>
      <Muted style={{ marginBottom: spacing.lg }}>
        {progress.ism} {progress.familiya} — {progress.guruh}
      </Muted>

      {topics.map((t) => {
        const score = getTopicScore(progress, t.id);
        const testAns = progress.testAnswers[t.id] || {};
        const caseAns = progress.caseAnswers[t.id] || {};
        const testCorrect = t.tests.filter((q) => testAns[q.id] === q.correctIndex).length;
        const caseCorrect = t.cases.filter((c) => caseAns[c.id] === c.correctIndex).length;

        return (
          <Card key={t.id}>
            <Text style={styles.topicTitle}>
              {t.emoji} {t.short}: {t.title}
            </Text>
            <View style={{ marginTop: spacing.sm }}>
              <Muted>
                Test: {testCorrect}/{t.tests.length} · Case: {caseCorrect}/{t.cases.length} · Ball: {score}
              </Muted>
              <ProgressBar progress={Math.min(100, (score / 60) * 100)} color={t.color} />
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}

// === Leaderboard Tab ===
function LeaderboardTab({ progress }: { progress: Progress }) {
  // Calculate yakuniy test scores for each subject
  const subjectResults = subjects.map((sub) => {
    const yakuniyKey = `yakuniy_${sub.id}`;
    const answers = (progress as Record<string, unknown>)[yakuniyKey] as Record<string, number> || {};
    const answeredCount = Object.keys(answers).length;
    const totalCount = sub.yakuniyTests.length;
    const correctCount = sub.yakuniyTests.filter((q) => answers[q.id] === q.correctIndex).length;
    const percentage = totalCount > 0 && answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    return { sub, answeredCount, totalCount, correctCount, percentage };
  });

  const totalAnswered = subjectResults.reduce((s, r) => s + r.answeredCount, 0);
  const totalQuestions = subjectResults.reduce((s, r) => s + r.totalCount, 0);
  const totalCorrect = subjectResults.reduce((s, r) => s + r.correctCount, 0);
  const overallPercentage = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  return (
    <ScrollView style={styles.tabContent} contentContainerStyle={{ padding: spacing.lg }}>
      <Text style={styles.heroTitle}>{'\ud83c\udfc6'} Reyting</Text>
      <Muted style={{ marginBottom: spacing.lg }}>
        {progress.familiya} {progress.ism} — {progress.guruh}
      </Muted>

      {totalAnswered === 0 ? (
        <Card style={{ alignItems: 'center', padding: spacing.xl }}>
          <Text style={{ fontSize: 48 }}>{'\ud83d\udcdd'}</Text>
          <Text style={[styles.topicTitle, { marginTop: spacing.md, textAlign: 'center' }]}>
            Hali test ishlanmagan
          </Text>
          <Muted style={{ textAlign: 'center', marginTop: spacing.sm }}>
            Yakuniy nazorat testlarini ishlang — natijalaringiz shu yerda ko'rinadi
          </Muted>
        </Card>
      ) : (
        <>
          <Card style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 48 }}>{overallPercentage >= 80 ? '\ud83c\udfc6' : overallPercentage >= 60 ? '\ud83e\udd48' : '\ud83e\udd49'}</Text>
            <Text style={[styles.heroTitle, { marginTop: spacing.sm }]}>
              {overallPercentage}%
            </Text>
            <Muted>{totalCorrect}/{totalAnswered} to'g'ri javob</Muted>
            <Muted style={{ marginTop: 4 }}>Jami: {totalAnswered}/{totalQuestions} savol ishlangan</Muted>
          </Card>

          {subjectResults.filter((r) => r.answeredCount > 0).map((r) => (
            <Card key={r.sub.id} style={{ borderLeftWidth: 3, borderLeftColor: r.sub.color }}>
              <View style={styles.topicRow}>
                <Text style={{ fontSize: 28 }}>{r.sub.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topicTitle}>{r.sub.title}</Text>
                  <Muted>
                    {r.correctCount}/{r.answeredCount} to'g'ri · {r.percentage}%
                  </Muted>
                  <ProgressBar progress={r.percentage} color={r.sub.color} />
                </View>
              </View>
            </Card>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tabContent: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  heroTitle: {
    color: colors.text,
    fontSize: font.hero,
    fontWeight: '800',
    textAlign: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.card,
    gap: spacing.md,
  },
  backBtn: {
    color: colors.primary,
    fontSize: font.md,
    fontWeight: '700',
  },
  topBarTitle: {
    color: colors.text,
    fontSize: font.md,
    fontWeight: '600',
    flex: 1,
  },
  subTabs: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.card,
  },
  subTab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  subTabActive: {
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
  },
  subTabText: {
    color: colors.textDim,
    fontSize: font.sm,
    fontWeight: '600',
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
    paddingBottom: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  tabActive: {
    borderTopWidth: 2,
    borderTopColor: colors.primary,
  },
  tabEmoji: { fontSize: 20 },
  tabLabel: {
    color: colors.textMuted,
    fontSize: font.xs,
    marginTop: 2,
  },
  tabLabelActive: {
    color: colors.primary,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statBox: { alignItems: 'center' },
  statNum: {
    color: colors.text,
    fontSize: font.xxl,
    fontWeight: '800',
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  topicTitle: {
    color: colors.text,
    fontSize: font.lg,
    fontWeight: '700',
  },
  topicMeta: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  formField: { marginTop: spacing.md },
  fieldLabel: {
    color: colors.textDim,
    fontSize: font.sm,
    fontWeight: '600',
    marginBottom: 4,
  },
  fieldInput: {
    backgroundColor: colors.bg,
    color: colors.text,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: font.md,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
});
