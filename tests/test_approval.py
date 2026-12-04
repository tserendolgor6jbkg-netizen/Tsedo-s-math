"""Шинэ сурагчийн бүртгэлийг багш зөвшөөрөх урсгал."""
import unittest

import server
from tests import test_eesh_pdf

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class ApprovalTests(unittest.TestCase):
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def setUp(self):
        test_eesh_pdf.EeshPdfTests.setUp(self)
        previous = server.REQUIRE_APPROVAL
        server.REQUIRE_APPROVAL = True
        self.addCleanup(setattr, server, "REQUIRE_APPROVAL", previous)
        server.RATE_LIMITS.clear()
        self.teacher = self.user("teacher@example.test", "teacher")

    def session(self, client):
        return client.request("GET", "/api/session")[1]["user"]

    def waiting(self):
        return self.teacher.request("GET", "/api/teacher/registrations")[1]["registrations"]

    def test_pending_student_is_a_guest_until_approved(self):
        student = self.user("alpha@example.test")
        self.assertTrue(self.session(student)["pending"])
        self.assertFalse(self.session(self.teacher)["pending"])
        for method, path, body in (("GET", "/api/student/dashboard", None), ("GET", "/api/chat/contacts", None),
                                   ("GET", "/api/leaderboard", None),
                                   ("POST", "/api/ai/chat", {"messages": [{"role": "user", "content": "1+1"}]})):
            code, result = student.request(method, path, body)
            self.assertEqual((code, result["error"]), (403, "pending_approval"), path)
        self.assertEqual(student.request("GET", "/api/home?grade=12")[1]["role"], "guest")
        self.assertEqual(student.request("GET", "/api/teacher/registrations")[0], 403)
        items = self.waiting()
        self.assertEqual([item["email"] for item in items], ["alpha@example.test"])
        self.assertNotIn("password_hash", items[0])
        self.assertEqual(self.teacher.request("GET", "/api/home?grade=12")[1]["pending_registrations"], 1)
        payload = {"ids": [items[0]["id"]], "action": "approve"}
        self.assertEqual(student.request("POST", "/api/teacher/registrations", payload)[0], 403)
        self.assertEqual(self.teacher.request("POST", "/api/teacher/registrations", payload)[1], {"changed": 1})
        self.assertFalse(self.session(student)["pending"])
        self.assertEqual(student.request("GET", "/api/student/dashboard")[0], 200)

    def test_reject_deletes_only_pending_accounts(self):
        student = self.user("alpha@example.test")
        pending_id = self.session(student)["id"]
        teacher_id = self.session(self.teacher)["id"]
        code, result = self.teacher.request("POST", "/api/teacher/registrations",
                                            {"ids": [pending_id, teacher_id], "action": "reject"})
        self.assertEqual((code, result), (200, {"changed": 1}))
        self.assertIsNone(self.session(student))
        self.assertEqual(self.session(self.teacher)["id"], teacher_id)
        self.assertEqual(self.waiting(), [])
        self.assertEqual(self.teacher.request("POST", "/api/teacher/registrations", {"ids": [], "action": "reject"})[0], 400)

    def test_class_code_or_teacher_adding_approves(self):
        classroom = self.teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})[1]["class"]
        joined = self.user("alpha@example.test")
        self.assertEqual(joined.request("POST", "/api/classes/join", {"join_code": "00000000"})[0], 404)
        self.assertTrue(self.session(joined)["pending"])
        self.assertEqual(joined.request("POST", "/api/classes/join", {"join_code": classroom["join_code"]})[0], 200)
        self.assertFalse(self.session(joined)["pending"])
        added = self.user("beta@example.test")
        self.assertEqual(self.teacher.request("POST", f"/api/classes/{classroom['id']}/students",
                                              {"identifier": "beta@example.test"})[0], 201)
        self.assertFalse(self.session(added)["pending"])
        self.assertEqual(self.waiting(), [])


if __name__ == "__main__":
    unittest.main()
