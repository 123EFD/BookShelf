import { Platform, StyleSheet, Text, View, Pressable, Button, TextInput } from "react-native";
import { useState, useEffect, useRef } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Crypto from "expo-crypto";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import {
  initializePlannerDatabase,
  insertAssignment,
  loadAssignments,
  SUBJECTS,
  updateAssignment,
  updateAssignmentCompletion,
} from "../src/data/planner-db";
import type { Assignment } from "../src/domain/planner";

export default function Page() {
  return (
    <SQLiteProvider databaseName="bookshelf.db" onInit={initializePlannerDatabase}>
      <PlannerScreen />
    </SQLiteProvider>
  );
}

function PlannerScreen() {
  const db = useSQLiteContext();
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [savedAssignments, setSavedAssignments] = useState<Assignment[]>([]);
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

  useEffect(() => {
    let active = true;

    async function loadSavedAssignments() {
      try {
        const assignments = await loadAssignments(db);
        if (active) {
          setSavedAssignments(assignments);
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
  }, [db, loadAttempt]);

  const showMode = (currentMode: "date" | "time") => {
    setShow(true);
    setMode(currentMode);
  };

  const selectedSubject = SUBJECTS.find((subject) => subject.id === titleId);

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

    const existingAssignment = savedAssignments.find(item => item.id === editId);
    if (editId !== null && !existingAssignment) {
      setError("This assignment is no longer available to edit.");
      return;
    }

    writeInProgress.current = true;
    setIsSaving(true);
    setError(null);
    try {
      const assignment: Assignment = {
        id: existingAssignment?.id ?? Crypto.randomUUID(),
        subjectId: selectedSubject.id,
        title: trimTitle,
        dueAtMs,
        done: existingAssignment?.done ?? false,
      };

      if (existingAssignment) {
        await updateAssignment(db, assignment);
        setSavedAssignments(previous =>
          previous.map(item => item.id === assignment.id ? assignment : item)
        );
        setEditId(null);
      } else {
        await insertAssignment(db, assignment);
        setSavedAssignments(previous => [...previous, assignment]);
      }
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

    const done = !item.done;
    writeInProgress.current = true;
    setIsSaving(true);
    setError(null);
    try {
      await updateAssignmentCompletion(db, item.id, done);
      setSavedAssignments(previous =>
        previous.map(row => row.id === item.id ? { ...row, done } : row)
      );
    } catch {
      setError("Couldn't update the completion status. Try again.");
    } finally {
      writeInProgress.current = false;
      setIsSaving(false);
    }
  }

  return (
    <View style={styles.container}>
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

        {SUBJECTS.map((subject) => {
          const isSelected = subject.id === titleId;
          return (
            <Pressable
              key={subject.id}
              onPress={() => setTitleId(subject.id)}
              style={[styles.button, isSelected && styles.selectedButton]}
              disabled={isSaving}
            >
              <Text style={[styles.buttonText, isSelected && styles.selectedButtonText]}>
                {subject.title}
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
          placeholder={selectedSubject ? `Enter a title for ${selectedSubject.title}` : "Select a subject first"}
        />
        {selectedSubject && (
          <Text style={styles.subtitle}>Stored: {selectedSubject.title}</Text>
        )}

        <Button
          title={isSaving ? "Saving…" : editId ? "Save changes" : "Save"}
          onPress={handleSave}
          disabled={isSaving || show || loadStatus !== "ready"}
        />
        {error && <Text accessibilityRole="alert">{error}</Text>}
        {loadStatus === "loading" && <Text>Loading assignments…</Text>}
        {loadStatus === "failed" && (
          <>
            <Text accessibilityRole="alert">Unable to load assignments.</Text>
            <Button title="Retry loading" onPress={() => {
              setLoadStatus("loading");
              setLoadAttempt(attempt => attempt + 1);
            }} />
          </>
        )}

        {savedAssignments.map(item => (
          <View key={item.id}>
            <Text>{item.title}</Text>
            <Button title="Edit" onPress={() => handleEdit(item)} disabled={isSaving || show} />
            <Button
              title={item.done ? "Mark as Not Done" : "Mark as Done"}
              onPress={() => checkBoxToggle(item)}
              disabled={isSaving}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    padding: 24,
  },
  main: {
    flex: 1,
    justifyContent: "center",
    maxWidth: 960,
    marginHorizontal: "auto",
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
  }
});
