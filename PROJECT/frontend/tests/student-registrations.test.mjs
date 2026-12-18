import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    addBeds, addRoom, getStudentBed, getStudents, syncStudentRegistrations, updateStudent,
} from '../src/lib/store.ts';

const registered = (id, role = 'STUDENT') => ({ id, role, phone: '0000000000', created_at: '2026-12-18T08:00:00Z' });

beforeEach(() => {
    const storage = new Map();
    Object.defineProperty(globalThis, 'window', { value: {}, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
    }, configurable: true });
});

test('a student account creates one matching active enrollment; admin is excluded', () => {
    const rows = syncStudentRegistrations([registered('test-student'), registered('test-admin', 'ADMIN'), registered('test-student')]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, 'test-student');
    assert.equal(rows[0].active, true);
    assert.equal(rows[0].join_date, '2026-12-18');
    assert.equal(rows[0].phone, '0000000000');
    assert.deepEqual(getStudents(), rows);
});

test('reconciliation backfills older accounts and preserves existing assignments and active status', () => {
    const [student] = syncStudentRegistrations([registered('existing')]);
    updateStudent(student.id, { bed_id: 'existing-bed', active: false });
    const rows = syncStudentRegistrations([registered('existing'), registered('older')]);
    assert.deepEqual(rows.map(row => row.user_id), ['existing', 'older']);
    assert.equal(rows[0].id, student.id);
    assert.equal(rows[0].bed_id, 'existing-bed');
    assert.equal(rows[0].active, false);
    assert.deepEqual(syncStudentRegistrations([registered('existing'), registered('older')]), rows);
});

test('student dashboard resolves only the student’s own room and bed and tolerates missing assignments', () => {
    const [assigned, unassigned] = syncStudentRegistrations([registered('assigned'), registered('unassigned')]);
    const room = addRoom({ room_number: '101', floor: 1, rent_amount: 5000, capacity: 1 });
    const [bed] = addBeds([{ bed_number: '2', room_id: room.id, is_occupied: true }]);
    updateStudent(assigned.id, { bed_id: bed.id });
    assert.deepEqual(getStudentBed('assigned'), { roomNumber: '101', bedNumber: '2' });
    assert.equal(getStudentBed('unassigned'), undefined);
    updateStudent(unassigned.id, { bed_id: 'deleted-bed' });
    assert.equal(getStudentBed('unassigned'), undefined);
});
