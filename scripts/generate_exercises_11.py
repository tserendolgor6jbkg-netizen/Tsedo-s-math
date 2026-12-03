"""Build the 11th-grade practice bank from the checked-in curriculum map.

The generator keeps every variant tied to an actual chapter/topic and criterion.
It deliberately uses exact, parameterized problems so the answer key is reproducible.
"""

from __future__ import annotations

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CURRICULUM = ROOT / "data" / "curriculum_11_content.json"
OUTPUT = ROOT / "data" / "exercises_11.json"
LEVELS = [("basic", 1), ("standard", 2), ("advanced", 3)]


def problem(chapter_index: int, topic_index: int, n: int, level: str) -> tuple[str, str, str, str]:
    a = n + 1
    b = n + 2
    c = n + 3
    p = f"{level} түвшин, {n}-р хувилбар: "
    if chapter_index == 1:
        if topic_index == 0:
            return p + f"(x−{a})(x+{b})=0 тэгшитгэлийг бод.", f"{a},-{b}", "Үржвэр тэгтэй тэнцүү тул үржигдэхүүн тус бүрийг тэгтэй тэнцүүлнэ.", "Үржигдэхүүн бүрийн тэг болох утгыг ол."
        if topic_index == 1:
            return p + f"x²−{a+b}x+{a*b}≤0 тэнцэтгэл бишийг бод.", f"[{a},{b}]", "Илэрхийллийг (x−a)(x−b) хэлбэрт задлаад тэмдэгтийн мужийг авна.", "Хоёр язгуурыг олж тоон шулуунд тэмдэглэ."
        return p + f"y=x²−{a+b}x+{a*b} графикт y<0 байх x-ийн мужийг ол.", f"({a},{b})", "Парабол доош биш, дээш нээгдэнэ; график x тэнхлэгээс доор байх завсрыг авна.", "Графикийн x-тэнхлэгтэй огтлолцох цэгүүдийг ол."
    if chapter_index == 2:
        if topic_index == 0:
            return p + f"y={a}x+{b} шулуун ба y=−x+{a+b} шулууны огтлолцлыг ол.", f"({b},{a+b-a*b})", "Хоёр тэгшитгэлийг тэнцүүлж x-ийг олно, дараа нь y-д орлуулна.", "Хоёр шулууны y илэрхийллийг тэнцүүл."
        if topic_index == 1:
            return p + f"x+y={a+b}, x−y={a-b} системийг бод.", f"x={a},y={b}", "Хоёр тэгшитгэлийг нэмэхэд 2x=2a гарна.", "Тэгшитгэлүүдийг нэмээд x-ийг ол."
        if topic_index == 2:
            return p + f"A=[[{a},1],[1,1]] матрицын тодорхойлогчийг ол.", str(a-1), "2×2 матрицын det=ad−bc томьёог хэрэглэнэ.", "det(A)=ad−bc."
        return p + f"x+y+z={a+b+c}, x+y−z={a+b-c}, x−y+z={a-b+c} системийг бод.", f"x={a},y={b},z={c}", "Гауссын аргаар мөрийн хувиргалт хийж гурван үл мэдэгдэхийг тус тус олно.", "Хоёр тэгшитгэлийг хасаж нэг хувьсагчийг тусгаарла."
    if chapter_index == 3:
        if topic_index == 0:
            return p + f"f(x)={a}x+{b} бол f({c})-ийг ол.", str(a*c+b), "Өгсөн x-ийн утгыг функцийн томьёонд орлуулна.", "x-ийн оронд хувилбарын тоог орлуул."
        if topic_index == 1:
            return p + f"f(x)={a}x−{b} функцийн урвууг ол.", f"(x+{b})/{a}", "y={a}x−{b} гэж бичээд x, y-г сольж x-ийг илэрхийлнэ.", "x ба y-г сольсны дараа шинэ x-ийг тусгаарла."
        if topic_index == 2:
            return p + f"log₂(x)={n+2} тэгшитгэлийг бод.", str(2**(n+2)), "Логарифмын тодорхойлолтоор x=2^(n+2).", "log₂x=k бол x=2^k."
        return p + f"f(x)=x+{a}, g(x)={b}x бол (g∘f)({n})-ийг ол.", str(b*(n+a)), "Эхлээд f(n)-ийг олж g-д орлуулна.", "Дотоод функцээс эхэл."
    if chapter_index == 4:
        if topic_index == 0:
            return p + f"a₁={a}, d={b} арифметик прогрессийн a₍{n+3}₎-г ол.", str(a+(n+2)*b), "aₙ=a₁+(n−1)d томьёог хэрэглэнэ.", "Ерөнхий гишүүний томьёонд n={n+3} орлуул."
        if topic_index == 1:
            return p + f"a₁={a}, q=2 геометр прогрессийн a₍{n+2}₎-г ол.", str(a*2**(n+1)), "aₙ=a₁q^(n−1).", "Ерөнхий гишүүний томьёонд орлуул."
        return p + f"(x+{a})²−ийг задлан бич.", f"x²+{2*a}x+{a*a}", "(x+a)²=x²+2ax+a² биномын томьёо хэрэглэнэ.", "Дундах гишүүн 2ax байна."
    if chapter_index == 5:
        if topic_index == 0:
            return p + f"A(0,{a}), B({b},{c}) цэгүүдээр дайрах шулууны налалтыг ол.", str((c-a)/b), "k=(y₂−y₁)/(x₂−x₁).", "y-ийн ялгаврыг x-ийн ялгаварт хуваа."
        if topic_index == 1:
            return p + f"Төв нь O(0,0), радиус нь {a} тойргийн тэгшитгэлийг бич.", f"x²+y²={a*a}", "Тойргийн стандарт хэлбэр x²+y²=r².", "Радиусыг квадрат зэрэгт дэвшүүл."
        return p + f"A(0,0), B({a},{b}) цэгүүдийн хоорондох зайг ол.", f"√({a*a+b*b})", "d=√((x₂−x₁)²+(y₂−y₁)²).", "Координатын ялгавруудын квадратыг нэм."
    if chapter_index == 6:
        if topic_index == 0:
            return p + "sin 30°+cos 60°-ийн утгыг ол.", "1", "sin30°=1/2, cos60°=1/2.", "Тусгай өнцгийн утгуудыг хэрэглэ."
        if topic_index == 1:
            return p + f"y={a}sin x функцийн далайцыг ол.", str(a), "y=A sin x функцийн далайц |A| байна.", "sin-ийн өмнөх коэффициентийг ажигла."
        return p + "0°≤x≤360° мужид sin x=0 тэгшитгэлийг бод.", "0°,180°,360°", "Синус x тэнхлэгийг 0°,180°,360°-д огтлоно.", "Нэг бүтэн үеийн огтлолцлыг жагсаа."
    if chapter_index == 7:
        if topic_index == 0:
            return p + f"a=({a},{b}) векторын уртыг ол.", f"√({a*a+b*b})", "|a|=√(a₁²+a₂²).", "Компонентуудын квадратуудын нийлбэрийн язгуурыг ол."
        if topic_index == 1:
            return p + f"A(1,{a}), B({b},{c}) бол AB векторыг ол.", f"({b-1},{c-a})", "AB=(x_B−x_A,y_B−y_A).", "B цэгийн координатаас A цэгийн координатыг хас."
        return p + f"a=({a},1), b=(2,{b}) бол a·b-г ол.", str(2*a+b), "Скаляр үржвэр a·b=a₁b₁+a₂b₂.", "Харгалзах компонентуудыг үржүүлж нэм."
    if chapter_index in {8, 9}:
        if topic_index == 0:
            return p + f"f(x)=x^{n+2}+{a}x функцийн уламжлалыг ол.", f"{n+2}x^{n+1}+{a}", "(x^m)'=mx^(m−1), (cx)'=c.", "Зэрэгт функцийн уламжлалын дүрмийг хэрэглэ."
        if topic_index == 1:
            return p + f"f(x)=x²−{a}x функцийн стационар цэгийн x координатыг ол.", str(a/2), "f'(x)=2x−a=0 нөхцөлийг хэрэглэнэ.", "Уламжлалыг тэгтэй тэнцүүл."
        return p + f"s(t)=t²+{a}t хөдөлгөөний хурдыг t={b} үед ол.", str(2*b+a), "v(t)=s'(t)=2t+a.", "Байрлалын уламжлал нь хурд."
    if chapter_index == 10:
        if topic_index == 0:
            return p + f"∫{a}x^{n+1} dx интегралыг ол.", f"{a}x^{n+2}/{n+2}+C", "∫x^m dx=x^(m+1)/(m+1)+C.", "Зэргийг нэгээр нэмээд шинэ зэрэгт хуваа."
        if topic_index == 1:
            return p + f"∫₀^{a} 2x dx тодорхой интегралыг ол.", str(a*a), "[x²]₀^a=a².", "Дээд хязгаарт утга өгөөд доод хязгаарын утгыг хас."
        return p + f"y=x, x=0, x={a}, y=0-ээр хашигдсан талбайг ол.", str(a*a/2), "S=∫₀^a x dx=a²/2.", "Муруйн доорх талбайг интегралаар ол."
    if topic_index == 0:
        return p + f"{a},{b},{c} өгөгдлийн арифметик дунджийг ол.", str(b), "Дундаж нь нийт утгуудын нийлбэрийг тооны тоонд хуваасантай тэнцүү.", "Гурван тоог нэмээд 3-т хуваа."
    if topic_index == 1:
        return p + f"{a},{b},{c},{b+2},{c+2} өгөгдлийн медианыг ол.", str(c), "Эрэмбэлсэн өгөгдлийн голын утга нь медиан.", "Өгөгдлийг өсөхөөр эрэмбэл."
    return p + f"Q1={a}, Q3={c} бол IQR-ийг ол.", str(c-a), "IQR=Q3−Q1.", "Дээд квартилээс доод квартилыг хас."


def main() -> None:
    curriculum = json.loads(CURRICULUM.read_text(encoding="utf-8"))
    exercises = []
    for chapter_index, chapter in enumerate(curriculum["chapters"], start=1):
        criterion = chapter["criteria"][0]["id"]
        for topic_index, topic in enumerate(chapter["topics"]):
            for level, points in LEVELS:
                for n in range(1, 11):
                    prompt, answer, explanation, hint = problem(chapter_index, topic_index, n, level)
                    exercises.append({
                        "id": f"g11-{chapter_index:02d}-{topic_index:02d}-{level[:1]}-{n:02d}",
                        "chapter_id": chapter["id"], "topic": topic, "level": level,
                        "prompt": prompt, "answer": answer, "explanation": explanation,
                        "hint": hint, "points": points, "criteria": [criterion],
                    })
    OUTPUT.write_text(json.dumps(exercises, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"generated {len(exercises)} exercises")


if __name__ == "__main__":
    main()
