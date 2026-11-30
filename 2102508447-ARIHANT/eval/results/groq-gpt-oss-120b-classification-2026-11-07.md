# classification — groq

| metric | value |
|---|---|
| n | 50 |
| n_objective | 34 |
| n_subjective | 16 |
| category_accuracy | 0.9 |
| kind_accuracy | 0.9 |
| kind_accuracy_objective | 1.0 |
| kind_accuracy_subjective | 0.6875 |
| recall | {'need': 0.88, 'want': 0.875, 'regret': 1.0} |
| false_regrets | 0 |
| errors | 0 |

| id | result | detail |
|---|---|---|
| c01 | ok | Monthly rent share → Rent/need (expected Rent/need) |
| c02 | ok | Swiggy biryani → Dining/want (expected Dining/want) |
| c03 | ok | Metro card recharge for college commute → Transport/need (expected Transport/need) |
| c04 | ok | Netflix subscription → Subscriptions/want (expected Subscriptions/want, subjective) |
| c05 | ok | Credit card late payment fee → EMI & Loans/regret (expected EMI & Loans/regret) |
| c06 | ok | GATE exam registration fee → Education/need (expected Education/need) |
| c07 | ok | Zepto vegetables and atta → Groceries/need (expected Groceries/need) |
| c08 | ok | PVR movie tickets → Entertainment/want (expected Entertainment/want) |
| c09 | ok | Apollo Pharmacy fever medicine → Health/need (expected Health/need) |
| c10 | ok | Amazon Bluetooth earbuds → Shopping/want (expected Shopping/want, subjective) |
| c11 | ok | Jio mobile recharge → Utilities/need (expected Utilities/need) |
| c12 | ok | Duplicate Swiggy charge, billed twice fo → Dining/regret (expected Dining/regret) |
| c13 | ok | Weekend trip to Lonavala with friends → Travel/want (expected Travel/want) |
| c14 | ok | Spotify Premium, haven't opened it in mo → Subscriptions/regret (expected Subscriptions/regret) |
| c15 | ok | Semester textbooks → Education/need (expected Education/need) |
| c16 | diff | Cab to airport for internship interview → Transport/want (expected Transport/need, subjective) |
| c17 | ok | Starbucks cold coffee → Dining/want (expected Dining/want) |
| c18 | ok | Library fine for overdue books → Education/regret (expected Education/regret) |
| c19 | diff | College mess monthly fee → Groceries/need (expected Dining/need, subjective) |
| c20 | ok | Home loan EMI → EMI & Loans/need (expected EMI & Loans/need) |
| c21 | ok | Zomato dinner with team → Dining/want (expected Dining/want) |
| c22 | ok | BESCOM electricity bill → Utilities/need (expected Utilities/need) |
| c23 | ok | Amazon Prime annual membership → Subscriptions/want (expected Subscriptions/want) |
| c24 | ok | Uber to office on a rainy day → Transport/need (expected Transport/need, subjective) |
| c25 | ok | Gym membership → Health/want (expected Health/want, subjective) |
| c26 | ok | Zara jacket → Shopping/want (expected Shopping/want) |
| c27 | diff | ATM withdrawal penalty charge → EMI & Loans/regret (expected Other/regret, subjective) |
| c28 | diff | Monthly SIP contribution → Savings/want (expected Savings/need, subjective) |
| c29 | ok | BigBasket monthly groceries → Groceries/need (expected Groceries/need) |
| c30 | diff | Term insurance premium → EMI & Loans/need (expected Health/need, subjective) |
| c31 | ok | Impulse purchase: gaming console → Shopping/want (expected Shopping/want) |
| c32 | ok | Doctor consultation fee → Health/need (expected Health/need) |
| c33 | ok | Late payment fee on electricity bill → Utilities/regret (expected Utilities/regret) |
| c34 | ok | Cinema and popcorn → Entertainment/want (expected Entertainment/want) |
| c35 | ok | Bought the same headphones twice by mist → Shopping/regret (expected Shopping/regret) |
| c36 | diff | Co-working space day pass → Other/want (expected Other/need, subjective) |
| c37 | ok | Adobe Creative Cloud subscription → Subscriptions/need (expected Subscriptions/need, subjective) |
| c38 | ok | Petrol for the car → Transport/need (expected Transport/need, subjective) |
| c39 | ok | Swiggy lunch → Dining/want (expected Dining/want) |
| c40 | diff | Client dinner at a restaurant → Dining/need (expected Dining/want, subjective) |
| c41 | ok | Wifi broadband bill → Utilities/need (expected Utilities/need) |
| c42 | ok | Apple Pencil for client work → Shopping/need (expected Shopping/need, subjective) |
| c43 | ok | Forgot to cancel Canva Pro, charged agai → Subscriptions/regret (expected Subscriptions/regret) |
| c44 | ok | Apartment rent → Rent/need (expected Rent/need) |
| c45 | ok | Birthday gift for a friend → Shopping/want (expected Shopping/want) |
| c46 | ok | Health insurance premium → Health/need (expected Health/need) |
| c47 | ok | Online course on UX research → Education/need (expected Education/need, subjective) |
| c48 | diff | Parking fine → Other/regret (expected Transport/regret) |
| c49 | diff | Haircut and grooming → Health/need (expected Other/want, subjective) |
| c50 | ok | Water purifier service → Utilities/need (expected Utilities/need) |
