import requests, re
from nltk.stem import WordNetLemmatizer
from collections import Counter

scrabble_list = 'https://raw.githubusercontent.com/redbo/scrabble/master/dictionary.txt'
wordle_ans_link = 'https://raw.githubusercontent.com/jack-cook-repo/wordle-solver/main/answers.txt'

def wordle_response(answer,guess):
    ls = [0]*5
    remaining_letters = {letter: answer.count(letter) for letter in answer}
    for i in range(5):
        if guess[i]==answer[i]:
            ls[i]=1
            remaining_letters[guess[i]]-=1
    for i in range(5):
        if ls[i]!=1:
            if guess[i] not in answer or not remaining_letters[guess[i]]:
                pass
            else:
                ls[i]=2
                remaining_letters[guess[i]]-=1
    return ls
         
def wordle(answer,word_list=wordle_ans_link):
    def word_freq_scorer(w):
        return sum(freq_list[i].get(w[i], 0.0) for i in range(5)) / (5 - len(set(w)) + 1)
    valid_words = eval(requests.get(word_list).text)
    wnl = WordNetLemmatizer()
    valid_words = [(word,0) for word in valid_words if len(word)==5 and wnl.lemmatize(word)==word]
    freq_list,wrong_letters,tried_words = [0]*5,set(),[]
    for tries in range(6):
        for i in range(5):
            cter = Counter([word[i] for (word,_) in valid_words])
            freq_list[i] ={key: val / sum(cter.values()) for key,val in cter.items()}
        valid_words = sorted([(word,word_freq_scorer(word)) for (word,_) in valid_words],key=lambda x: x[1],reverse=True)
        counts = {}
        tried_words.append(valid_words[0][0])
        result = wordle_response(answer,tried_words[-1])
        if result == [1,1,1,1,1]: break
        yellows = ''.join(re.escape(tried_words[-1][i]) if val==2 else '.' for i,val in enumerate(result))
        greens = ''.join(re.escape(tried_words[-1][i]) if val==1 else '.' for i,val in enumerate(result))
        for i,val in enumerate(result):
            if val in (1,2): counts[tried_words[-1][i]] = counts.setdefault(tried_words[-1][i],0) + 1
        for i in range(5):
            if tried_words[-1][i] not in counts.keys(): wrong_letters.add(tried_words[-1][i])
        valid_words = [(x,y) for (x,y) in valid_words if re.compile(greens).match(x) 
                       and not any(letter in x for letter in wrong_letters) 
                       and all(x.count(letter) >=count for letter,count in counts.items())
                       and (yellows=='.....' or not re.compile(yellows).match(x))]
    print(f"Guesses:\n{tries + 1}\n\nWords used:",*tried_words,sep="\n")
    return

wordle('teary')