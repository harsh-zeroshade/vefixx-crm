import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';
import type { DailyTask, DailyTaskStatus } from '../types';
import { createDailyTask, deleteDailyTask, listDailyTasks, updateDailyTask } from '../lib/dailyTasks';
import { toLocalDateKey } from '../lib/format';
import Card from '../components/Card';
import Button from '../components/Button';
import ScreenHeader from '../components/ScreenHeader';
import Skeleton from '../components/Skeleton';
import AppDialog from '../components/AppDialog';

type FilterKey = 'all' | 'today' | 'open' | 'done';

const STATUS_META: Record<
  DailyTaskStatus,
  { label: string; icon: keyof typeof Ionicons.glyphMap; colorKey: 'warning' | 'info' | 'success' }
> = {
  pending: { label: 'Pending', icon: 'ellipse-outline', colorKey: 'warning' },
  in_progress: { label: 'In Progress', icon: 'time-outline', colorKey: 'info' },
  completed: { label: 'Completed', icon: 'checkmark-circle', colorKey: 'success' },
};

function nextStatus(status: DailyTaskStatus): DailyTaskStatus {
  if (status === 'pending') return 'in_progress';
  if (status === 'in_progress') return 'completed';
  return 'pending';
}

function tomorrowKey(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toLocalDateKey(d);
}

function prettyDate(key: string): string {
  const d = new Date(`${key}T00:00:00`);
  if (isNaN(d.getTime())) return key;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
}

export default function TasksScreen() {
  const { colors, radius, font } = useTheme();
  const insets = useSafeAreaInsets();
  const today = toLocalDateKey(new Date());

  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filter, setFilter] = useState<FilterKey>('all');

  // New task composer
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskDate, setTaskDate] = useState(today);
  const [composerOpen, setComposerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit own task
  const [editing, setEditing] = useState<DailyTask | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DailyTask | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setError(null);
    try {
      const list = await listDailyTasks();
      setTasks(list);
    } catch {
      setError('Could not load tasks. Pull down to try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const addTask = async () => {
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setFormError('Task title must be at least 2 characters.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const created = await createDailyTask({
        title: cleanTitle,
        description: description.trim() || undefined,
        task_date: taskDate,
      });
      if (created) setTasks((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setTaskDate(today);
      setComposerOpen(false);
    } catch {
      setFormError('Could not add the task. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const cycleStatus = async (task: DailyTask) => {
    const next = nextStatus(task.status);
    setError(null);
    setBusyId(task.id);
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
    try {
      const updated = await updateDailyTask({ id: task.id, status: next });
      if (updated) setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    } catch {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)));
      setError('Could not update task status. Try again.');
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (task: DailyTask) => {
    setEditing(task);
    setEditTitle(task.title);
    setEditDescription(task.description ?? '');
    setFormError(null);
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (editTitle.trim().length < 2) return;
    setEditBusy(true);
    try {
      const updated = await updateDailyTask({
        id: editing.id,
        title: editTitle.trim(),
        description: editDescription.trim() || null,
      });
      if (updated) setTasks((prev) => prev.map((t) => (t.id === editing.id ? updated : t)));
      setEditing(null);
    } catch {
      setError('Could not save changes. Try again.');
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDailyTask(deleteTarget.id);
      setTasks((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      setError('Could not delete the task. Try again.');
    } finally {
      setDeleting(false);
    }
  };

  const counts = useMemo(
    () => ({
      all: tasks.length,
      today: tasks.filter((t) => t.task_date === today).length,
      open: tasks.filter((t) => t.status !== 'completed').length,
      done: tasks.filter((t) => t.status === 'completed').length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      in_progress: tasks.filter((t) => t.status === 'in_progress').length,
    }),
    [tasks, today]
  );

  const visible = useMemo(() => {
    const list = tasks.filter((t) => {
      if (filter === 'today') return t.task_date === today;
      if (filter === 'open') return t.status !== 'completed';
      if (filter === 'done') return t.status === 'completed';
      return true;
    });
    const rank = (t: DailyTask) => (t.task_date === today ? 0 : t.task_date > today ? 1 : t.status === 'completed' ? 3 : 2);
    return [...list].sort((a, b) => rank(a) - rank(b) || (a.task_date < b.task_date ? 1 : -1) || b.id - a.id);
  }, [tasks, filter, today]);

  const filterChips: { key: FilterKey; label: string }[] = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'today', label: `Today (${counts.today})` },
    { key: 'open', label: `Open (${counts.open})` },
    { key: 'done', label: `Done (${counts.done})` },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: 110 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader
          icon="list"
          title="Task workspace"
          subtitle="Plan, prioritise and complete today's work."
          right={
            <Button
              label="Add task"
              variant="outline"
              size="sm"
              icon="add-outline"
              onPress={() => {
                setComposerOpen((v) => !v);
                setFormError(null);
              }}
            />
          }
        />

        {/* Stats grid */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          {[
            { label: 'Total tasks', value: counts.all, color: colors.text },
            { label: 'Completed', value: counts.done, color: colors.success },
            { label: 'Remaining', value: counts.open, color: '#F4B84A' },
          ].map((s) => (
            <View
              key={s.label}
              style={{
                flex: 1,
                paddingVertical: 13,
                paddingHorizontal: 11,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: 'rgba(14,23,41,0.72)',
              }}
            >
              <Text style={{ fontSize: 8, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', color: '#617692' }}>
                {s.label}
              </Text>
              <Text style={{ fontSize: 20, fontWeight: '700', color: s.color, marginTop: 6, fontVariant: ['tabular-nums'] }}>
                {s.value}
              </Text>
            </View>
          ))}
        </View>

        {/* Composer */}
        {composerOpen && (
          <Card style={{ marginBottom: 14, gap: 10 }}>
            <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.textFaint, letterSpacing: 0.8, textTransform: 'uppercase' }}>
              Add your own task
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="What do you need to finish?"
              placeholderTextColor={colors.textFaint}
              maxLength={160}
              style={{
                backgroundColor: colors.surfaceAlt,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 12,
                paddingVertical: 11,
                fontSize: font.base,
                color: colors.text,
              }}
            />
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Details (optional)"
              placeholderTextColor={colors.textFaint}
              maxLength={1000}
              multiline
              style={{
                backgroundColor: colors.surfaceAlt,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 12,
                paddingVertical: 11,
                fontSize: font.sm,
                color: colors.text,
                minHeight: 62,
                textAlignVertical: 'top',
              }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                { key: today, label: 'Today' },
                { key: tomorrowKey(), label: 'Tomorrow' },
              ].map((opt) => {
                const active = taskDate === opt.key;
                return (
                  <Pressable
                    key={opt.label}
                    onPress={() => setTaskDate(opt.key)}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 9,
                      borderRadius: radius.md,
                      backgroundColor: active ? colors.primarySoft : colors.surfaceAlt,
                      borderWidth: 1,
                      borderColor: active ? colors.primary + '80' : colors.border,
                    }}
                  >
                    <Text style={{ fontSize: font.sm, fontWeight: '700', color: active ? colors.primary : colors.textMuted }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {formError ? <Text style={{ fontSize: font.xs, color: colors.danger }}>{formError}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                label="Cancel"
                variant="secondary"
                size="sm"
                onPress={() => {
                  setComposerOpen(false);
                  setFormError(null);
                }}
                disabled={saving}
              />
              <Button
                label="Add Task"
                variant="primary"
                size="sm"
                icon="checkmark-outline"
                loading={saving}
                onPress={addTask}
                fullWidth
              />
            </View>
          </Card>
        )}

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
          {filterChips.map((chip) => {
            const active = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                onPress={() => setFilter(chip.key)}
                style={{
                  minHeight: 34,
                  paddingHorizontal: 12,
                  justifyContent: 'center',
                  borderRadius: 10,
                  backgroundColor: active ? 'rgba(67,136,255,0.10)' : 'rgba(255,255,255,0.02)',
                  borderWidth: 1,
                  borderColor: active ? 'rgba(67,136,255,0.30)' : colors.border,
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: '700', color: active ? '#86B4FF' : '#7186A2' }}>
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Ionicons name="alert-circle-outline" size={15} color={colors.danger} />
            <Text style={{ flex: 1, fontSize: font.sm, color: colors.danger }}>{error}</Text>
            <Button label="Retry" variant="ghost" size="xs" onPress={() => load()} />
          </View>
        ) : null}

        {loading && !tasks.length ? (
          <View style={{ gap: 10 }}>
            <Skeleton height={74} />
            <Skeleton height={74} />
            <Skeleton height={74} />
          </View>
        ) : visible.length === 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: 34, gap: 10 }}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: colors.surfaceAlt,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="checkmark-done-outline" size={28} color={colors.textFaint} />
            </View>
            <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.text }}>
              {tasks.length === 0 ? 'No tasks yet' : 'No tasks in this filter'}
            </Text>
            <Text style={{ fontSize: font.sm, color: colors.textMuted, textAlign: 'center', lineHeight: 20, paddingHorizontal: 20 }}>
              Add your own daily task and keep your work on track. Your admin can see the tasks you add.
            </Text>
            <Button label="Add your first task" variant="primary" size="sm" icon="add-outline" onPress={() => setComposerOpen(true)} />
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {visible.map((task) => {
              const meta = STATUS_META[task.status];
              const statusColor = colors[meta.colorKey];
              const statusSoft =
                meta.colorKey === 'warning'
                  ? colors.warningSoft
                  : meta.colorKey === 'info'
                    ? colors.infoSoft
                    : colors.successSoft;
              const busy = busyId === task.id;
              const done = task.status === 'completed';
              return (
                <Card key={task.id} style={{ padding: 14 }}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      disabled={busy}
                      onPress={() => cycleStatus(task)}
                      accessibilityLabel={`Change status of ${task.title}`}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: statusSoft,
                        borderWidth: 1.5,
                        borderColor: statusColor + '70',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: 1,
                        opacity: busy ? 0.5 : 1,
                      }}
                    >
                      <Ionicons
                        name={done ? 'checkmark' : task.status === 'in_progress' ? 'time-outline' : 'ellipse-outline'}
                        size={18}
                        color={statusColor}
                      />
                    </TouchableOpacity>

                    <View style={{ flex: 1, gap: 4 }}>
                      <Text
                        style={{
                          fontSize: font.base,
                          fontWeight: '700',
                          color: done ? colors.textMuted : colors.text,
                          textDecorationLine: done ? 'line-through' : 'none',
                        }}
                      >
                        {task.title}
                      </Text>
                      {task.description ? (
                        <Text style={{ fontSize: font.sm, color: colors.textMuted, lineHeight: 19 }} numberOfLines={3}>
                          {task.description}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: statusSoft,
                            borderRadius: radius.pill,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderWidth: 1,
                            borderColor: statusColor + '40',
                          }}
                        >
                          <Text style={{ fontSize: font.xs, fontWeight: '700', color: statusColor }}>{meta.label}</Text>
                        </View>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: colors.surfaceAlt,
                            borderRadius: radius.pill,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderWidth: 1,
                            borderColor: colors.border,
                          }}
                        >
                          <Ionicons name="calendar-outline" size={11} color={colors.textFaint} />
                          <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>
                            {task.task_date === today ? 'Today' : prettyDate(task.task_date)}
                          </Text>
                        </View>
                        {task.self_assigned ? (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              backgroundColor: colors.accentSoft,
                              borderRadius: radius.pill,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderWidth: 1,
                              borderColor: colors.accent + '35',
                            }}
                          >
                            <Ionicons name="person-outline" size={11} color={colors.accent} />
                            <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.accent }}>My task</Text>
                          </View>
                        ) : task.project_name ? (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              backgroundColor: colors.surfaceAlt,
                              borderRadius: radius.pill,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderWidth: 1,
                              borderColor: colors.border,
                            }}
                          >
                            <Ionicons name="folder-outline" size={11} color={colors.textFaint} />
                            <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>
                              {task.project_name}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>

                    {task.self_assigned ? (
                      <View style={{ gap: 6 }}>
                        <TouchableOpacity onPress={() => openEdit(task)} accessibilityLabel={`Edit ${task.title}`} style={{ padding: 4 }}>
                          <Ionicons name="pencil-outline" size={17} color={colors.textFaint} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setDeleteTarget(task)} accessibilityLabel={`Delete ${task.title}`} style={{ padding: 4 }}>
                          <Ionicons name="trash-outline" size={17} color={colors.danger} />
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        <Text style={{ fontSize: font.xs, color: colors.textFaint, textAlign: 'center', marginTop: 16 }}>
          Tap the circle to change status: Pending → In Progress → Completed
        </Text>
      </ScrollView>

      {/* Edit modal */}
      <Modal visible={Boolean(editing)} animationType="fade" transparent onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 }}>
          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: font.lg, fontWeight: '800', color: colors.text }}>Edit task</Text>
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="Task title"
              placeholderTextColor={colors.textFaint}
              maxLength={160}
              style={{
                backgroundColor: colors.surfaceAlt,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 12,
                paddingVertical: 11,
                fontSize: font.base,
                color: colors.text,
              }}
            />
            <TextInput
              value={editDescription}
              onChangeText={setEditDescription}
              placeholder="Details (optional)"
              placeholderTextColor={colors.textFaint}
              multiline
              maxLength={1000}
              style={{
                backgroundColor: colors.surfaceAlt,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 12,
                paddingVertical: 11,
                fontSize: font.sm,
                color: colors.text,
                minHeight: 70,
                textAlignVertical: 'top',
              }}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <Button label="Cancel" variant="secondary" size="sm" onPress={() => setEditing(null)} disabled={editBusy} />
              <Button label="Save" variant="primary" size="sm" icon="checkmark-outline" loading={editBusy} onPress={saveEdit} fullWidth />
            </View>
          </Card>
        </View>
      </Modal>

      <AppDialog
        visible={Boolean(deleteTarget)}
        tone="danger"
        icon="trash-outline"
        title="Delete task?"
        description={deleteTarget ? `"${deleteTarget.title}" will be removed for you and your admin.` : ''}
        onRequestClose={() => setDeleteTarget(null)}
        actions={[
          { label: 'Delete', variant: 'danger', onPress: confirmDelete, loading: deleting },
          { label: 'Cancel', variant: 'secondary', onPress: () => setDeleteTarget(null) },
        ]}
      />
    </View>
  );
}
