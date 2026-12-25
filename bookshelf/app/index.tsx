import { Platform, StyleSheet, Text, View, Pressable, Button, TextInput, ScrollView } from "react-native";
import { useState, useEffect, useRef, useCallback } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Crypto from "expo-crypto";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import {
  initializePlannerDatabase,
  insertAssignment,
  loadAssignments,
  loadSubjects,
  updateAssignment,
  updateAssignmentCompletion,
  type PlannerAssignment,
  type Subject,
} from "../src/data/planner-db";
import type { Assignment } from "../src/domain/planner";
import type { ErrorBoundaryProps } from "expo-router";
import type { SQLiteDatabase } from "expo-sqlite";

export default function Page() {
  const [database , setDatabase] = useState(false);

  const prepareDatabase = useCallback(async (db: SQLiteDatabase) => {
    try {
      await initializePlannerDatabase(db);
    } catch (err) {
      await db.closeAsync().catch(() => undefined);
      throw err;
    }

    setDatabase(true);
  }, []);

  return (
    <View style={{flex: 1}}>
      {!database && <Text>Opening database...</Text>}
      <SQLiteProvider databaseName="bookshelf.db" onInit={prepareDatabase}>
        <PlannerScreen />
      </SQLiteProvider>
    </View>
  );
}

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View>
      <Text accessibilityRole="alert">Bookshelf could not open.</Text>
      <Button title="Try again" onPress={() => void retry()} />
    </View>
  );
}

function PlannerScreen() {
  const db = useSQLiteContext();
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [savedAssignments, setSavedAssignments] = useState<PlannerAssignment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [titleId, setTitleId] = useState("");
  const [date, setDate] = useState(() => new Date());
  const [mode, setMode] = useState<"date" | "time">("date");
  const [show, setShow] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const writeInProgress = useRef(false);
  const [loadStatus, setLoadStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [filterSubjectId, setFilterSubjectId] = useState<string | null>(null);
  const sections = [
    { title : "Next up", rows : savedAssignments.filter(a => !a.done) },
    { title : "Completed", rows : savedAssignments.filter(a => a.done) },
  ];

  useEffect(() => {
    let active = true;

    async function loadSavedAssignments() {
      try {
        const [subjectRows, assignmentRows] = await Promise.all([
          loadSubjects(db),
          loadAssignments(db, filterSubjectId),
        ]);
        if (active) {
          setSubjects(subjectRows);
          setSavedAssignments(assignmentRows);
          setLoadStatus("ready");
        }
      } catch {
        if (active) setLoadStatus("failed");
      }
    }

    void loadSavedAssignments();
    return () => {
      active = false;
    };
  }, [db, filterSubjectId, loadAttempt]);

  function chooseFilter(id: string | null) {
    if (id === filterSubjectId) return;
    setLoadStatus("loading");
    setFilterSubjectId(id);
  }

  function reloadPlanner() {
    setLoadStatus("loading");
    setLoadAttempt(attempt => attempt + 1);
  }

  const showMode = (currentMode: "date" | "time") => {
    setShow(true);
    setMode(currentMode);
  };

  const selectedSubject = subjects.find((subject) => subject.id === titleId);

  async function handleSave() {
    if (loadStatus !== "ready" || writeInProgress.current) return;

    const trimTitle = assignmentTitle.trim();
    const dueAtMs = date.getTime();

    if (!selectedSubject) {
      setError("Please select a subject.");
      return;
    }

    if (!trimTitle) {
      setError("Please enter an assignment title.");
      return;
    }

    if (!Number.isFinite(dueAtMs)) {
      setError("Please select a valid date and time.");
      return;
    }

    writeInProgress.current = true;
    setIsSaving(true);
    setError(null);
    try {
      const fields = {
        subjectId: selectedSubject.id,
        title: trimTitle,
        dueAtMs,
      };

      if (editId !== null) {
        await updateAssignment(db, { id: editId, ...fields });
        setEditId(null);
      } else {
        await insertAssignment(db, { id: Crypto.randomUUID(), ...fields, done: false });
      }

      reloadPlanner();
    } catch {
      setError("Couldn't save the assignment. Try again.");
    } finally {
      writeInProgress.current = false;
      setIsSaving(false);
    }
  }

  function handleEdit(item: Assignment) {
    setEditId(item.id);
    setAssignmentTitle(item.title);
    setTitleId(item.subjectId);
    setDate(new Date(item.dueAtMs));
  }

  async function checkBoxToggle(item: Assignment) {
    if (loadStatus !== "ready" || writeInProgress.current) return;

    writeInProgress.current = true;
    setIsSaving(true);
    setError(null);
    try {
      await updateAssignmentCompletion(db, item.id, !item.done);
      reloadPlanner();
    } catch {
      setError("Couldn't update the completion status. Try again.");
    } finally {
      writeInProgress.current = false;
      setIsSaving(false);
    }
  }

  return (
    <ScrollView style={styles.scrollView} contentContainerStyle={styles.container}>
      <View style={styles.main}>
        <Text style={styles.title}>BookShelf</Text>
        <Text style={styles.subtitle}>Selected: {date.toLocaleString()}</Text>

        {show && (
          <>
            <DateTimePicker
              value={date}
              mode={mode}
              is24Hour={true}
              onValueChange={(_event, selectedDate) => {
                setDate(selectedDate);
                if (Platform.OS === "android") setShow(false);
              }}
              onDismiss={() => setShow(false)}
            />
            {Platform.OS === "ios" && (
              <Button title="Close picker" onPress={() => setShow(false)} />
            )}
          </>
        )}

        <View style={styles.buttonGroup}>
          <Pressable
            onPress={() => showMode("date")}
            style={styles.button}
            disabled={isSaving}
          >
            <Text style={styles.buttonText}>Select Date</Text>
          </Pressable>
          <Pressable
            onPress={() => showMode("time")}
            style={styles.button}
            disabled={isSaving}
          >
            <Text style={styles.buttonText}>Select Time</Text>
          </Pressable>
        </View>

        {subjects.map((subject) => {
          const isSelected = subject.id === titleId;
          return (
            <Pressable
              key={subject.id}
              onPress={() => setTitleId(subject.id)}
              style={[styles.button, isSelected && styles.selectedButton]}
              disabled={isSaving}
            >
              <Text style={[styles.buttonText, isSelected && styles.selectedButtonText]}>
                {subject.name}
              </Text>
            </Pressable>
          );
        })}

        <Text>Assignment Title:</Text>
        <TextInput
          style={{ height: 40, borderColor: 'gray', borderWidth: 1, marginBottom: 12, paddingHorizontal: 8, fontSize: 25 }}
          value={assignmentTitle}
          onChangeText={setAssignmentTitle}
          editable={!isSaving}
          placeholder={selectedSubject ? `Enter a title for ${selectedSubject.name}` : "Select a subject first"}
        />
        {selectedSubject && (
          <Text style={styles.subtitle}>Stored: {selectedSubject.name}</Text>
        )}

        <Button
          title={isSaving ? "Saving…" : editId ? "Save changes" : "Save"}
          onPress={handleSave}
          disabled={isSaving || show || loadStatus !== "ready"}
        />
        {error && <Text accessibilityRole="alert">{error}</Text>}
        <Text>Filter assignments</Text>
        <View style={styles.buttonGroup}>
          <Button title="All" onPress={() => chooseFilter(null)} disabled={isSaving || filterSubjectId === null} />
          {subjects.map(subject => (
            <Button
              key={subject.id}
              title={subject.name}
              onPress={() => chooseFilter(subject.id)}
              disabled={isSaving || filterSubjectId === subject.id}
            />
          ))}
        </View>

        {loadStatus === "loading" && <Text>Loading assignments…</Text>}
        {loadStatus === "failed" && (
          <>
            <Text accessibilityRole="alert">Unable to load planner data.</Text>
            <Button title="Retry loading" onPress={reloadPlanner} />
          </>
        )}

        {loadStatus === "ready" && sections.map(item => (
          <View key={item.title}>
            <Text>{item.title}</Text>
            {item.rows.length === 0 && <Text>No assignments</Text> }
            {item.rows.map(item => (
              <View key={item.id}>
                <Text style={styles.assignmentTitle}>{item.title}</Text>
                <Text>{item.subjectName}  · {new Date(item.dueAtMs).toLocaleString()}</Text>
                <Button title="Edit" onPress={() => handleEdit(item)} disabled={isSaving || show} />
                <Button
                  title={item.done ? "Mark as Not Done" : "Mark as Done"}
                  onPress={() => checkBoxToggle(item)}
                  disabled={isSaving}
                />            
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    padding: 24,
  },
  scrollView: {
    flex: 1,
  },
  main: {
    width: "100%",
    maxWidth: 960,
  },
  title: {
    fontSize: 64,
    fontWeight: "bold",
  },
  subtitle: {
    fontSize: 36,
    color: "#38434D",
  },
  button: {
    backgroundColor: "#841584",
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginVertical: 8,
    borderRadius: 6,
  },
  selectedButton: {
    backgroundColor: "#5A0F5A",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 18,
    textAlign: "center",
  },
  selectedButtonText: {
    color: "#FFFFFF",
  },
  buttonGroup: {
    flexDirection: "row",
    gap: 12,
  },
  assignmentTitle: {
    fontWeight: "bold",
    fontSize: 16,
  }
});
