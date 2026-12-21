def sign_up(client, email="a@example.com", password="correct-horse-1"):
    r = client.post("/signup", data={"email": email, "password": password},
                    follow_redirects=False)
    assert r.status_code == 303, r.text
    return r
